"use client";

import { useEffect, useRef, useState } from "react";
import styles from "./customer.module.css";

export type MapPoint = { lat: number; lng: number };

type DeliveryMapProps = {
  store: MapPoint;
  customer: MapPoint | null;
  driver: MapPoint | null;
  /** Short label above the map so the tracker is obvious. */
  title?: string;
};

type LeafletNS = typeof import("leaflet");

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

/**
 * Leaflet + OSM tiles. Client-only; invalidates size after mount so sticky
 * tracker layouts still get a real interactive map.
 */
export function DeliveryMap({
  store,
  customer,
  driver,
  title = "Live map",
}: DeliveryMapProps) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<{
    map: import("leaflet").Map;
    driverMarker: import("leaflet").CircleMarker | null;
    customerMarker: import("leaflet").CircleMarker | null;
    storeMarker: import("leaflet").CircleMarker | null;
    L: LeafletNS;
  } | null>(null);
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
          zoomControl: true,
          attributionControl: true,
        });
        L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
          maxZoom: 19,
          attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
        }).addTo(map);

        const storeMarker = L.circleMarker([store.lat, store.lng], {
          radius: 8,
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
            radius: 8,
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
            radius: 9,
            color: "#8a1f11",
            fillColor: "#c43c24",
            fillOpacity: 1,
            weight: 2,
          })
            .bindTooltip("Driver", { permanent: false })
            .addTo(map);
        }

        const points: [number, number][] = [[store.lat, store.lng]];
        if (customer) points.push([customer.lat, customer.lng]);
        if (driver) points.push([driver.lat, driver.lng]);
        if (points.length === 1) {
          map.setView(points[0], 14);
        } else {
          map.fitBounds(L.latLngBounds(points), { padding: [36, 36], maxZoom: 15 });
        }

        // Sticky / just-mounted layouts often report 0 size on first paint.
        const refresh = () => {
          map.invalidateSize();
          if (points.length === 1) {
            map.setView(points[0], 14);
          } else {
            map.fitBounds(L.latLngBounds(points), { padding: [36, 36], maxZoom: 15 });
          }
        };
        requestAnimationFrame(refresh);
        window.setTimeout(refresh, 50);
        window.setTimeout(refresh, 250);

        resizeObserver = new ResizeObserver(() => {
          map.invalidateSize();
        });
        resizeObserver.observe(host);

        mapRef.current = { map, driverMarker, customerMarker, storeMarker, L };
        setError(null);
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : "Map failed to load.");
        }
      }
    })();

    return () => {
      cancelled = true;
      resizeObserver?.disconnect();
      if (mapRef.current) {
        mapRef.current.map.remove();
        mapRef.current = null;
      }
    };
    // Recreate when destinations change; driver updates in the effect below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [store.lat, store.lng, customer?.lat, customer?.lng]);

  useEffect(() => {
    const current = mapRef.current;
    if (!current) return;
    const { L, map } = current;
    if (!driver) {
      if (current.driverMarker) {
        map.removeLayer(current.driverMarker);
        current.driverMarker = null;
      }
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
    map.invalidateSize();
  }, [driver?.lat, driver?.lng, driver]);

  return (
    <div className={styles.mapWrap}>
      <h3 className={styles.mapTitle}>{title}</h3>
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
      </ul>
    </div>
  );
}
