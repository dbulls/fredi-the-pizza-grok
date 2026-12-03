/**
 * Store location, distance checks, and free Nominatim geocoding with an
 * in-memory cache. No paid API keys.
 */

export const STORE_ADDRESS = "1225 Geddes Ave, Ann Arbor, MI 48109";

/** Central Campus Classroom Building / 1225 Geddes (Nominatim). */
export const STORE_LOCATION = {
  lat: 42.2780232,
  lng: -83.7339545,
} as const;

export const MAX_DELIVERY_MILES = 15;

/** Assumed average city speed for simulated travel ETA. */
export const DRIVE_MPH = 22;

export type LatLng = { lat: number; lng: number };

type CacheEntry = { point: LatLng | null; at: number };

const geocodeCache = new Map<string, CacheEntry>();
const CACHE_TTL_MS = 24 * 60 * 60 * 1000;
let lastNominatimAt = 0;

export function haversineMiles(a: LatLng, b: LatLng): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const earth = 3958.7613;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const lat1 = toRad(a.lat);
  const lat2 = toRad(b.lat);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2;
  return 2 * earth * Math.asin(Math.min(1, Math.sqrt(h)));
}

export function lerpLatLng(a: LatLng, b: LatLng, t: number): LatLng {
  const clamped = Math.min(1, Math.max(0, t));
  return {
    lat: a.lat + (b.lat - a.lat) * clamped,
    lng: a.lng + (b.lng - a.lng) * clamped,
  };
}

export function travelMinutes(a: LatLng, b: LatLng): number {
  const miles = haversineMiles(a, b);
  if (miles <= 0) return 0;
  return Math.max(1, Math.ceil((miles / DRIVE_MPH) * 60));
}

export function normalizeAddress(address: string): string {
  return address.trim().replace(/\s+/g, " ").toLowerCase();
}

/**
 * Geocode an address with Nominatim. Returns null when the lookup fails so
 * callers can degrade gracefully.
 */
export async function geocodeAddress(address: string): Promise<LatLng | null> {
  const key = normalizeAddress(address);
  if (!key) return null;

  const cached = geocodeCache.get(key);
  if (cached && Date.now() - cached.at < CACHE_TTL_MS) {
    return cached.point;
  }

  const wait = Math.max(0, 1100 - (Date.now() - lastNominatimAt));
  if (wait > 0) await sleep(wait);
  lastNominatimAt = Date.now();

  const url = new URL("https://nominatim.openstreetmap.org/search");
  url.searchParams.set("format", "json");
  url.searchParams.set("limit", "1");
  url.searchParams.set("q", address.trim());

  try {
    const response = await fetch(url, {
      headers: {
        Accept: "application/json",
        "User-Agent": "FrediPizzaGrok/1.0 (local pizza shop demo; contact: shop@localhost)",
      },
      cache: "no-store",
      signal: AbortSignal.timeout(8000),
    });
    if (!response.ok) {
      geocodeCache.set(key, { point: null, at: Date.now() });
      return null;
    }
    const payload: unknown = await response.json();
    if (!Array.isArray(payload) || payload.length === 0) {
      geocodeCache.set(key, { point: null, at: Date.now() });
      return null;
    }
    const row = payload[0];
    if (!row || typeof row !== "object") {
      geocodeCache.set(key, { point: null, at: Date.now() });
      return null;
    }
    const lat = Number((row as { lat?: unknown }).lat);
    const lng = Number((row as { lon?: unknown }).lon);
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
      geocodeCache.set(key, { point: null, at: Date.now() });
      return null;
    }
    const point = { lat, lng };
    geocodeCache.set(key, { point, at: Date.now() });
    return point;
  } catch {
    return null;
  }
}

export async function validateDeliveryAddress(
  address: string,
): Promise<
  | { ok: true; point: LatLng; miles: number }
  | { ok: false; error: string }
> {
  const trimmed = address.trim();
  if (!trimmed) return { ok: false, error: "Delivery address is required." };
  const point = await geocodeAddress(trimmed);
  if (!point) {
    return {
      ok: false,
      error: "Could not find that address. Try a fuller street address with city and ZIP.",
    };
  }
  const miles = haversineMiles(STORE_LOCATION, point);
  if (miles > MAX_DELIVERY_MILES) {
    return {
      ok: false,
      error: `That address is about ${miles.toFixed(1)} miles away. Delivery is limited to ${MAX_DELIVERY_MILES} miles from the shop.`,
    };
  }
  return { ok: true, point, miles };
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
