"use client";

import { useEffect, useRef } from "react";
import styles from "./customer.module.css";

export type MapPoint = { lat: number; lng: number };

type DeliveryMapProps = {
  store: MapPoint;
  customer: MapPoint | null;
  driver: MapPoint | null;
};

/**
 * Leaflet + OSM tiles. Loaded only on the client so Next SSR stays clean.
 */
export function DeliveryMap({ store, customer, driver }: DeliveryMapProps) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<{
    map: import("leaflet").Map;
    driverMarker: import("leaflet").CircleMarker | null;
    customerMarker: import("leaflet").CircleMarker | null;
    storeMarker: import("leaflet").CircleMarker | null;
  } | null>(null);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    let cancelled = false;

    void (async () => {
      const L = await import("leaflet");
      if (cancelled || !hostRef.current) return;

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

      mapRef.current = { map, driverMarker, customerMarker, storeMarker };
    })();

    return () => {
      cancelled = true;
      if (mapRef.current) {
        mapRef.current.map.remove();
        mapRef.current = null;
      }
    };
    // Recreate when the destination changes; driver position updates below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [store.lat, store.lng, customer?.lat, customer?.lng]);

  useEffect(() => {
    const current = mapRef.current;
    if (!current) return;
    void import("leaflet").then((L) => {
      if (!mapRef.current) return;
      if (!driver) {
        if (mapRef.current.driverMarker) {
          mapRef.current.map.removeLayer(mapRef.current.driverMarker);
          mapRef.current.driverMarker = null;
        }
        return;
      }
      if (mapRef.current.driverMarker) {
        mapRef.current.driverMarker.setLatLng([driver.lat, driver.lng]);
      } else {
        mapRef.current.driverMarker = L.circleMarker([driver.lat, driver.lng], {
          radius: 9,
          color: "#8a1f11",
          fillColor: "#c43c24",
          fillOpacity: 1,
          weight: 2,
        })
          .bindTooltip("Driver", { permanent: false })
          .addTo(mapRef.current.map);
      }
    });
  }, [driver?.lat, driver?.lng, driver]);

  return (
    <div className={styles.mapWrap}>
      <div ref={hostRef} className={styles.map} role="img" aria-label="Delivery map" />
      <ul className={styles.mapLegend}>
        <li>
          <span className={`${styles.dot} ${styles.dotStore}`} /> Shop
        </li>
        <li>
          <span className={`${styles.dot} ${styles.dotYou}`} /> You
        </li>
        <li>
          <span className={`${styles.dot} ${styles.dotDriver}`} /> Driver
        </li>
      </ul>
    </div>
  );
}
