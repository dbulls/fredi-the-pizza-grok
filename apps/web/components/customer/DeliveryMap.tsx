"use client";

import { useEffect, useRef, useState } from "react";
import styles from "./customer.module.css";

export type MapPoint = { lat: number; lng: number };

type DeliveryMapProps = {
  store: MapPoint;
  customer: MapPoint | null;
  driver: MapPoint | null;
  /** Short label for the map. Compact mode uses it as the accessible name only. */
  title?: string;
  /** Small square, without the title and legend. */
  compact?: boolean;
};

type LeafletNS = typeof import("leaflet");

type MapHandle = {
  map: import("leaflet").Map;
  driverMarker: import("leaflet").CircleMarker | null;
  customerMarker: import("leaflet").CircleMarker | null;
  storeMarker: import("leaflet").CircleMarker | null;
  routeLine: import("leaflet").Polyline | null;
  /** True when the current polyline came from OSRM (not a 2-point fallback). */
  routeIsOsrm: boolean;
  L: LeafletNS;
};

const ROUTE_DEBOUNCE_MS = 1200;
/** Re-fetch when an endpoint moves more than ~40m. */
const ROUTE_MOVE_THRESHOLD_DEG = 0.00035;

function leafletAPI(mod: unknown): LeafletNS {
  if (!mod || typeof mod !== "object") {
    throw new Error("Leaflet failed to load.");
  }
  const record = mod as { default?: unknown; map?: unknown };
  if (typeof record.map === "function") return mod as LeafletNS;
  if (record.default && typeof record.default === "object") {
    const nested = record.default as { map?: unknown };
    if (typeof nested.map === "function") return record.default as LeafletNS;
  }
  throw new Error("Leaflet map API missing.");
}

function straightLatLngs(from: MapPoint, to: MapPoint): [number, number][] {
  return [
    [from.lat, from.lng],
    [to.lat, to.lng],
  ];
}

function applyRouteLatLngs(
  handle: MapHandle,
  latlngs: [number, number][],
  fromOsrm: boolean,
): void {
  const { L, map } = handle;
  handle.routeIsOsrm = fromOsrm;
  if (handle.routeLine) {
    handle.routeLine.setLatLngs(latlngs);
    return;
  }
  handle.routeLine = L.polyline(latlngs, {
    color: "#c43c24",
    weight: 4,
    opacity: 0.9,
    lineJoin: "round",
  }).addTo(map);
}

function clearRouteLine(handle: MapHandle): void {
  if (!handle.routeLine) return;
  handle.map.removeLayer(handle.routeLine);
  handle.routeLine = null;
  handle.routeIsOsrm = false;
}

function pointsMovedMeaningfully(a: MapPoint | null, b: MapPoint | null): boolean {
  if (!a && !b) return false;
  if (!a || !b) return true;
  return (
    Math.abs(a.lat - b.lat) > ROUTE_MOVE_THRESHOLD_DEG ||
    Math.abs(a.lng - b.lng) > ROUTE_MOVE_THRESHOLD_DEG
  );
}

/** Same-origin proxy → OSRM street geometry as Leaflet [lat,lng] pairs. */
async function fetchRouteLatLngs(
  from: MapPoint,
  to: MapPoint,
  signal: AbortSignal,
): Promise<[number, number][]> {
  const params = new URLSearchParams({
    fromLat: String(from.lat),
    fromLng: String(from.lng),
    toLat: String(to.lat),
    toLng: String(to.lng),
  });
  const res = await fetch(`/api/geo/directions?${params.toString()}`, {
    cache: "no-store",
    signal,
  });
  if (!res.ok) {
    throw new Error(`Route HTTP ${res.status}`);
  }
  const data: unknown = await res.json();
  if (!data || typeof data !== "object" || !("coordinates" in data)) {
    throw new Error("Route response missing coordinates");
  }
  const coords = (data as { coordinates: unknown }).coordinates;
  if (!Array.isArray(coords) || coords.length < 2) {
    throw new Error("Route geometry empty");
  }
  const out: [number, number][] = [];
  for (const row of coords) {
    if (!Array.isArray(row) || row.length < 2) continue;
    const lat = Number(row[0]);
    const lng = Number(row[1]);
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) continue;
    out.push([lat, lng]);
  }
  if (out.length < 2) throw new Error("Route geometry invalid");
  return out;
}

type RouteOpts = {
  abortRef: { current: AbortController | null };
  lastEndsRef: { current: { from: MapPoint; to: MapPoint } | null };
  timerRef: { current: number | null };
  debounceMs?: number;
};

/**
 * Draw a route polyline. Shows a straight-line fallback from CURRENT `from`
 * immediately when endpoints change, then upgrades to street geometry via
 * /api/geo/directions. Tiny nudges keep an existing OSRM line; meaningful
 * moves (divert/teleport beyond threshold) always wipe the old trail and
 * re-fetch from the new driver/shop coords — never leave a path that starts
 * at a stale position.
 */
function setRouteLine(
  handle: MapHandle,
  from: MapPoint | null,
  to: MapPoint | null,
  opts: RouteOpts,
): void {
  const { abortRef, lastEndsRef, timerRef, debounceMs = 0 } = opts;

  if (timerRef.current !== null) {
    window.clearTimeout(timerRef.current);
    timerRef.current = null;
  }

  if (!from || !to) {
    abortRef.current?.abort();
    abortRef.current = null;
    clearRouteLine(handle);
    lastEndsRef.current = null;
    return;
  }

  const endsUnchanged =
    !!lastEndsRef.current &&
    !pointsMovedMeaningfully(lastEndsRef.current.from, from) &&
    !pointsMovedMeaningfully(lastEndsRef.current.to, to);

  // Keep a good OSRM polyline when endpoints have not moved meaningfully.
  if (endsUnchanged && handle.routeLine && handle.routeIsOsrm) {
    return;
  }

  // Meaningful move (or no street route yet): replace geometry immediately
  // from CURRENT `from` → `to`. This drops any outdated OSRM trail that still
  // starts at the old driver/shop position (e.g. after divert/teleport).
  applyRouteLatLngs(handle, straightLatLngs(from, to), false);

  // Drop the prior successful ends so a large divert cannot skip re-fetch
  // just because an older OSRM line is still on the map.
  if (!endsUnchanged) {
    lastEndsRef.current = null;
  }

  const schedule = () => {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    // Capture ends at fetch time so a late response never paints a stale path.
    const fetchFrom = from;
    const fetchTo = to;
    void (async () => {
      try {
        const latlngs = await fetchRouteLatLngs(fetchFrom, fetchTo, controller.signal);
        if (controller.signal.aborted) return;
        applyRouteLatLngs(handle, latlngs, true);
        lastEndsRef.current = { from: fetchFrom, to: fetchTo };
      } catch (err) {
        if (controller.signal.aborted) return;
        // Keep trying later — do not lock lastEndsRef on failure.
        if (!handle.routeLine || !handle.routeIsOsrm) {
          applyRouteLatLngs(handle, straightLatLngs(fetchFrom, fetchTo), false);
        }
        if (process.env.NODE_ENV !== "production") {
          console.warn("[DeliveryMap] street route failed; using straight line", err);
        }
      }
    })();
  };

  if (debounceMs > 0) {
    timerRef.current = window.setTimeout(schedule, debounceMs);
  } else {
    schedule();
  }
}

/**
 * Leaflet + OSM tiles. Client-only; invalidates size after mount so the
 * square still gets a real map. Draws a street-following route from the
 * driver (or shop before assignment) to the customer via OSRM (proxied),
 * with a straight-line fallback.
 */
export function DeliveryMap({
  store,
  customer,
  driver,
  title = "Live map",
  compact = false,
}: DeliveryMapProps) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<MapHandle | null>(null);
  const routeAbortRef = useRef<AbortController | null>(null);
  const routeTimerRef = useRef<number | null>(null);
  const lastRouteEndsRef = useRef<{ from: MapPoint; to: MapPoint } | null>(null);
  const [error, setError] = useState<string | null>(null);

  const storeLat = store.lat;
  const storeLng = store.lng;
  const customerLat = customer?.lat ?? null;
  const customerLng = customer?.lng ?? null;
  const driverLat = driver?.lat ?? null;
  const driverLng = driver?.lng ?? null;

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    let cancelled = false;
    let resizeObserver: ResizeObserver | null = null;

    void (async () => {
      try {
        const mod = await import("leaflet");
        if (cancelled || !hostRef.current) return;
        const L = leafletAPI(mod);

        const map = L.map(host, {
          zoomControl: !compact,
          attributionControl: true,
        });
        L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
          maxZoom: 19,
          attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
        }).addTo(map);

        const markerRadius = compact ? 5 : 8;
        const storeMarker = L.circleMarker([storeLat, storeLng], {
          radius: markerRadius,
          color: "#1a1a1a",
          fillColor: "#ffffff",
          fillOpacity: 1,
          weight: 2,
        })
          .bindTooltip("Shop", { permanent: false })
          .addTo(map);

        let customerMarker: import("leaflet").CircleMarker | null = null;
        if (customerLat !== null && customerLng !== null) {
          customerMarker = L.circleMarker([customerLat, customerLng], {
            radius: markerRadius,
            color: "#0b3d91",
            fillColor: "#0b3d91",
            fillOpacity: 0.9,
            weight: 2,
          })
            .bindTooltip("You", { permanent: false })
            .addTo(map);
        }

        const handle: MapHandle = {
          map,
          driverMarker: null,
          customerMarker,
          storeMarker,
          routeLine: null,
          routeIsOsrm: false,
          L,
        };

        // Initial route from shop → customer; driver effect upgrades once GPS exists.
        const to: MapPoint | null =
          customerLat !== null && customerLng !== null
            ? { lat: customerLat, lng: customerLng }
            : null;
        setRouteLine(handle, to ? { lat: storeLat, lng: storeLng } : null, to, {
          abortRef: routeAbortRef,
          lastEndsRef: lastRouteEndsRef,
          timerRef: routeTimerRef,
          debounceMs: 0,
        });

        const points: [number, number][] = [[storeLat, storeLng]];
        if (customerLat !== null && customerLng !== null) {
          points.push([customerLat, customerLng]);
        }
        const padding = compact ? 8 : 36;
        if (points.length === 1) {
          map.setView(points[0], 14);
        } else {
          map.fitBounds(L.latLngBounds(points), { padding: [padding, padding], maxZoom: 15 });
        }

        const refresh = () => {
          map.invalidateSize();
          if (points.length === 1) {
            map.setView(points[0], 14);
          } else {
            map.fitBounds(L.latLngBounds(points), { padding: [padding, padding], maxZoom: 15 });
          }
        };
        requestAnimationFrame(refresh);
        window.setTimeout(refresh, 50);
        window.setTimeout(refresh, 250);

        resizeObserver = new ResizeObserver(() => {
          map.invalidateSize();
        });
        resizeObserver.observe(host);

        mapRef.current = handle;
        setError(null);
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : "Map failed to load.");
        }
      }
    })();

    return () => {
      cancelled = true;
      if (routeTimerRef.current !== null) {
        window.clearTimeout(routeTimerRef.current);
        routeTimerRef.current = null;
      }
      routeAbortRef.current?.abort();
      routeAbortRef.current = null;
      lastRouteEndsRef.current = null;
      resizeObserver?.disconnect();
      if (mapRef.current) {
        mapRef.current.map.remove();
        mapRef.current = null;
      }
    };
    // Driver marker/route updates in the effect below — do not recreate the map on GPS ticks.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [storeLat, storeLng, customerLat, customerLng, compact]);

  useEffect(() => {
    const current = mapRef.current;
    if (!current) return;
    const { L, map } = current;

    if (driverLat === null || driverLng === null) {
      if (current.driverMarker) {
        map.removeLayer(current.driverMarker);
        current.driverMarker = null;
      }
      const to =
        customerLat !== null && customerLng !== null
          ? { lat: customerLat, lng: customerLng }
          : null;
      setRouteLine(current, to ? { lat: storeLat, lng: storeLng } : null, to, {
        abortRef: routeAbortRef,
        lastEndsRef: lastRouteEndsRef,
        timerRef: routeTimerRef,
        debounceMs: 0,
      });
      map.invalidateSize();
      return;
    }

    if (current.driverMarker) {
      current.driverMarker.setLatLng([driverLat, driverLng]);
    } else {
      current.driverMarker = L.circleMarker([driverLat, driverLng], {
        radius: compact ? 5 : 9,
        color: "#8a1f11",
        fillColor: "#c43c24",
        fillOpacity: 1,
        weight: 2,
      })
        .bindTooltip("Driver", { permanent: false })
        .addTo(map);
    }

    const to =
      customerLat !== null && customerLng !== null
        ? { lat: customerLat, lng: customerLng }
        : null;
    setRouteLine(current, { lat: driverLat, lng: driverLng }, to, {
      abortRef: routeAbortRef,
      lastEndsRef: lastRouteEndsRef,
      timerRef: routeTimerRef,
      debounceMs: ROUTE_DEBOUNCE_MS,
    });
    map.invalidateSize();
  }, [driverLat, driverLng, customerLat, customerLng, storeLat, storeLng, compact]);

  return (
    <div className={styles.mapWrap}>
      {compact ? null : <h3 className={styles.mapTitle}>{title}</h3>}
      <div ref={hostRef} className={styles.map} role="img" aria-label={title} />
      {error ? (
        <p className={styles.error} role="alert">
          {error}{" "}
          <a
            href={`https://www.openstreetmap.org/?mlat=${store.lat}&mlon=${store.lng}#map=14/${store.lat}/${store.lng}`}
            target="_blank"
            rel="noreferrer"
          >
            Open shop on OpenStreetMap
          </a>
        </p>
      ) : null}
      {compact ? null : (
        <ul className={styles.mapLegend}>
          <li>
            <span className={`${styles.dot} ${styles.dotStore}`} /> Shop
          </li>
          {customer ? (
            <li>
              <span className={`${styles.dot} ${styles.dotYou}`} /> You
            </li>
          ) : null}
          <li>
            <span className={`${styles.dot} ${styles.dotDriver}`} /> Driver
            {driver ? "" : " (after assignment)"}
          </li>
          <li>
            <span className={styles.routeSwatch} /> Route
          </li>
        </ul>
      )}
    </div>
  );
}
