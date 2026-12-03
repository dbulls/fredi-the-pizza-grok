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
  L: LeafletNS;
};

const OSRM_BASE = "https://router.project-osrm.org/route/v1/driving";
const ROUTE_DEBOUNCE_MS = 1500;
/** Re-fetch when an endpoint moves more than ~25m (degrees ≈ meters / 111_320). */
const ROUTE_MOVE_THRESHOLD_DEG = 0.00025;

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
): void {
  const { L, map } = handle;
  if (handle.routeLine) {
    handle.routeLine.setLatLngs(latlngs);
    return;
  }
  handle.routeLine = L.polyline(latlngs, {
    color: "#c43c24",
    weight: 4,
    opacity: 0.9,
    lineJoin: "round",
    dashArray: undefined,
  }).addTo(map);
}

function clearRouteLine(handle: MapHandle): void {
  if (!handle.routeLine) return;
  handle.map.removeLayer(handle.routeLine);
  handle.routeLine = null;
}

function pointsMovedMeaningfully(
  a: MapPoint | null,
  b: MapPoint | null,
): boolean {
  if (!a && !b) return false;
  if (!a || !b) return true;
  return (
    Math.abs(a.lat - b.lat) > ROUTE_MOVE_THRESHOLD_DEG ||
    Math.abs(a.lng - b.lng) > ROUTE_MOVE_THRESHOLD_DEG
  );
}

type OsrmRouteResponse = {
  code?: string;
  routes?: Array<{
    geometry?: {
      coordinates?: [number, number][];
    };
  }>;
};

/** Fetch OSRM GeoJSON LineString coords ([lng,lat]) and convert to Leaflet [lat,lng]. */
async function fetchOsrmLatLngs(
  from: MapPoint,
  to: MapPoint,
  signal: AbortSignal,
): Promise<[number, number][]> {
  const url = `${OSRM_BASE}/${from.lng},${from.lat};${to.lng},${to.lat}?overview=full&geometries=geojson`;
  const res = await fetch(url, { signal });
  if (!res.ok) {
    throw new Error(`OSRM HTTP ${res.status}`);
  }
  const data = (await res.json()) as OsrmRouteResponse;
  if (data.code !== "Ok" || !data.routes?.[0]?.geometry?.coordinates?.length) {
    throw new Error("OSRM returned no geometry");
  }
  return data.routes[0].geometry.coordinates.map(([lng, lat]) => [lat, lng]);
}

/**
 * Draw a route polyline. Never blocks map render: shows a straight-line
 * fallback when there is no route yet (or after OSRM failure), then upgrades
 * to street geometry when the request succeeds. Driver moves debounce the
 * re-fetch and keep the previous polyline until the new one arrives.
 */
function setRouteLine(
  handle: MapHandle,
  from: MapPoint | null,
  to: MapPoint | null,
  opts: {
    abortRef: { current: AbortController | null };
    lastEndsRef: { current: { from: MapPoint; to: MapPoint } | null };
    debounceMs?: number;
  },
): void {
  const { abortRef, lastEndsRef, debounceMs = 0 } = opts;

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

  // Skip redundant OSRM work when endpoints have not moved meaningfully.
  // Do not abort an in-flight request for the same ends.
  if (endsUnchanged && handle.routeLine) {
    return;
  }

  abortRef.current?.abort();
  abortRef.current = null;

  // Immediate visible fallback only when nothing is drawn yet; otherwise keep
  // the prior street route until the debounced OSRM response arrives.
  if (!handle.routeLine) {
    applyRouteLatLngs(handle, straightLatLngs(from, to));
  }

  const controller = new AbortController();
  abortRef.current = controller;

  const run = async () => {
    try {
      const latlngs = await fetchOsrmLatLngs(from, to, controller.signal);
      if (controller.signal.aborted) return;
      // Map may have been torn down while the request was in flight.
      if (!handle.map) return;
      applyRouteLatLngs(handle, latlngs);
      lastEndsRef.current = { from, to };
    } catch (err) {
      if (controller.signal.aborted) return;
      // Network / OSRM failure: ensure a straight-line fallback is visible.
      applyRouteLatLngs(handle, straightLatLngs(from, to));
      lastEndsRef.current = { from, to };
      if (process.env.NODE_ENV !== "production") {
        console.warn("[DeliveryMap] OSRM route failed; using straight line", err);
      }
    }
  };

  if (debounceMs > 0) {
    const timer = window.setTimeout(() => {
      void run();
    }, debounceMs);
    controller.signal.addEventListener("abort", () => {
      window.clearTimeout(timer);
    });
  } else {
    void run();
  }
}

/**
 * Leaflet + OSM tiles. Client-only; invalidates size after mount so the
 * square still gets a real map. Draws a street-following route from the
 * driver (or shop before assignment) to the customer via OSRM, with a
 * straight-line fallback.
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
  const lastRouteEndsRef = useRef<{ from: MapPoint; to: MapPoint } | null>(null);
  const [error, setError] = useState<string | null>(null);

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
        const storeMarker = L.circleMarker([store.lat, store.lng], {
          radius: markerRadius,
          color: "#1a1a1a",
          fillColor: "#ffffff",
          fillOpacity: 1,
          weight: 2,
        })
          .bindTooltip("Shop", { permanent: false })
          .addTo(map);

        let customerMarker: import("leaflet").CircleMarker | null = null;
        if (customer) {
          customerMarker = L.circleMarker([customer.lat, customer.lng], {
            radius: markerRadius,
            color: "#0b3d91",
            fillColor: "#0b3d91",
            fillOpacity: 0.9,
            weight: 2,
          })
            .bindTooltip("You", { permanent: false })
            .addTo(map);
        }

        let driverMarker: import("leaflet").CircleMarker | null = null;
        if (driver) {
          driverMarker = L.circleMarker([driver.lat, driver.lng], {
            radius: markerRadius,
            color: "#8a1f11",
            fillColor: "#c43c24",
            fillOpacity: 1,
            weight: 2,
          })
            .bindTooltip("Driver", { permanent: false })
            .addTo(map);
        }

        const handle: MapHandle = {
          map,
          driverMarker,
          customerMarker,
          storeMarker,
          routeLine: null,
          L,
        };
        // Route from simulated driver (or shop before assignment) to destination.
        // Non-blocking: straight line first, then OSRM upgrade.
        setRouteLine(handle, driver ?? (customer ? store : null), customer, {
          abortRef: routeAbortRef,
          lastEndsRef: lastRouteEndsRef,
          debounceMs: 0,
        });

        const points: [number, number][] = [[store.lat, store.lng]];
        if (customer) points.push([customer.lat, customer.lng]);
        if (driver) points.push([driver.lat, driver.lng]);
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
      routeAbortRef.current?.abort();
      routeAbortRef.current = null;
      lastRouteEndsRef.current = null;
      resizeObserver?.disconnect();
      if (mapRef.current) {
        mapRef.current.map.remove();
        mapRef.current = null;
      }
    };
    // Recreate when destinations change; driver updates in the effect below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [store.lat, store.lng, customer?.lat, customer?.lng, compact]);

  useEffect(() => {
    const current = mapRef.current;
    if (!current) return;
    const { L, map } = current;
    if (!driver) {
      if (current.driverMarker) {
        map.removeLayer(current.driverMarker);
        current.driverMarker = null;
      }
      setRouteLine(current, customer ? store : null, customer, {
        abortRef: routeAbortRef,
        lastEndsRef: lastRouteEndsRef,
        debounceMs: 0,
      });
      map.invalidateSize();
      return;
    }
    if (current.driverMarker) {
      current.driverMarker.setLatLng([driver.lat, driver.lng]);
    } else {
      current.driverMarker = L.circleMarker([driver.lat, driver.lng], {
        radius: 9,
        color: "#8a1f11",
        fillColor: "#c43c24",
        fillOpacity: 1,
        weight: 2,
      })
        .bindTooltip("Driver", { permanent: false })
        .addTo(map);
    }
    // Debounce OSRM while the driver moves; marker updates stay immediate.
    setRouteLine(current, driver, customer, {
      abortRef: routeAbortRef,
      lastEndsRef: lastRouteEndsRef,
      debounceMs: ROUTE_DEBOUNCE_MS,
    });
    map.invalidateSize();
  }, [driver?.lat, driver?.lng, driver, customer, store]);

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
