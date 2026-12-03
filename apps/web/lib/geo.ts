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

/** Assumed average city speed for simulated travel ETA (haversine miles). */
export const DRIVE_MPH = 30;

export type LatLng = { lat: number; lng: number };

type CacheEntry = { point: LatLng | null; at: number; precise: boolean };

const geocodeCache = new Map<string, CacheEntry>();
const CACHE_TTL_MS = 24 * 60 * 60 * 1000;
let lastNominatimAt = 0;

const VAGUE_PLACE_TYPES = new Set([
  "city",
  "town",
  "village",
  "hamlet",
  "suburb",
  "neighbourhood",
  "neighborhood",
  "county",
  "state",
  "municipality",
  "postcode",
  "country",
  "continent",
]);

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
 * Cheap local checks before calling Nominatim. Rejects obviously vague text.
 */
export function looksLikeStreetAddress(address: string): { ok: true } | { ok: false; error: string } {
  const trimmed = address.trim().replace(/\s+/g, " ");
  if (trimmed.length < 12) {
    return {
      ok: false,
      error: "Enter a full street address with city and ZIP (for example 500 S State St, Ann Arbor, MI 48109).",
    };
  }
  if (!/\d/.test(trimmed)) {
    return {
      ok: false,
      error: "Delivery address needs a street number (for example 500 S State St, Ann Arbor, MI 48109).",
    };
  }
  // Require some locality signal: ZIP, or city/state punctuation.
  const hasZip = /\b\d{5}(?:-\d{4})?\b/.test(trimmed);
  const hasCityState = /[a-z].*,\s*[a-z]{2,}/i.test(trimmed);
  if (!hasZip && !hasCityState) {
    return {
      ok: false,
      error: "Include the city and state or ZIP so we can find a real delivery address.",
    };
  }
  // Reject city-only style strings that still contain a digit somehow.
  if (/^(ann arbor|detroit|ypsilanti|saline|dexter)\b/i.test(trimmed) && !/^\d/.test(trimmed)) {
    return {
      ok: false,
      error: "That looks like a city, not a street address. Add the street number and street name.",
    };
  }
  return { ok: true };
}

function isPreciseGeocode(row: Record<string, unknown>): boolean {
  const cls = typeof row.class === "string" ? row.class : "";
  const typ = typeof row.type === "string" ? row.type : "";
  const display = typeof row.display_name === "string" ? row.display_name : "";
  const address = isRecord(row.address) ? row.address : null;

  if (cls === "boundary" || (cls === "place" && VAGUE_PLACE_TYPES.has(typ))) {
    return false;
  }
  if (VAGUE_PLACE_TYPES.has(typ) && cls === "place") {
    return false;
  }

  if (address) {
    const house = typeof address.house_number === "string" ? address.house_number : "";
    const road =
      typeof address.road === "string"
        ? address.road
        : typeof address.pedestrian === "string"
          ? address.pedestrian
          : typeof address.residential === "string"
            ? address.residential
            : "";
    if (house && road) return true;
    // Building / amenity without house_number still ok if display starts with digits.
    if (!house && !road && (address.city || address.town || address.village)) {
      return false;
    }
  }

  if (/^\d/.test(display.trim())) return true;
  if ((cls === "building" || cls === "amenity" || cls === "shop") && /\d/.test(display)) {
    return true;
  }
  return false;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

type GeocodeResult = { point: LatLng; precise: boolean; displayName: string } | null;

/**
 * Geocode an address with Nominatim. Returns null when the lookup fails.
 */
export async function geocodeAddress(address: string): Promise<GeocodeResult> {
  const key = normalizeAddress(address);
  if (!key) return null;

  const cached = geocodeCache.get(key);
  if (cached && Date.now() - cached.at < CACHE_TTL_MS) {
    if (!cached.point || !cached.precise) return null;
    return { point: cached.point, precise: true, displayName: address.trim() };
  }

  const wait = Math.max(0, 1100 - (Date.now() - lastNominatimAt));
  if (wait > 0) await sleep(wait);
  lastNominatimAt = Date.now();

  const url = new URL("https://nominatim.openstreetmap.org/search");
  url.searchParams.set("format", "json");
  url.searchParams.set("limit", "1");
  url.searchParams.set("addressdetails", "1");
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
      geocodeCache.set(key, { point: null, precise: false, at: Date.now() });
      return null;
    }
    const payload: unknown = await response.json();
    if (!Array.isArray(payload) || payload.length === 0 || !isRecord(payload[0])) {
      geocodeCache.set(key, { point: null, precise: false, at: Date.now() });
      return null;
    }
    const row = payload[0];
    const lat = Number(row.lat);
    const lng = Number(row.lon);
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
      geocodeCache.set(key, { point: null, precise: false, at: Date.now() });
      return null;
    }
    const precise = isPreciseGeocode(row);
    const point = { lat, lng };
    geocodeCache.set(key, { point: precise ? point : null, precise, at: Date.now() });
    if (!precise) return null;
    const displayName = typeof row.display_name === "string" ? row.display_name : address.trim();
    return { point, precise: true, displayName };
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
  const shape = looksLikeStreetAddress(address);
  if (!shape.ok) return shape;

  const found = await geocodeAddress(address);
  if (!found) {
    return {
      ok: false,
      error:
        "Could not verify that as a real street address. Use a full address with street number, street, city, and ZIP.",
    };
  }
  const miles = haversineMiles(STORE_LOCATION, found.point);
  if (miles > MAX_DELIVERY_MILES) {
    return {
      ok: false,
      error: `That address is about ${miles.toFixed(1)} miles away. Delivery is limited to ${MAX_DELIVERY_MILES} miles from the shop.`,
    };
  }
  return { ok: true, point: found.point, miles };
}

export type AddressSuggestion = {
  id: string;
  label: string;
  lat: number;
  lng: number;
};

type SuggestCacheEntry = { at: number; suggestions: AddressSuggestion[] };

const suggestCache = new Map<string, SuggestCacheEntry>();
const SUGGEST_TTL_MS = 10 * 60 * 1000;
let lastPhotonAt = 0;

/** Approximate Michigan bounding box for Photon (minLon,minLat,maxLon,maxLat). */
const MICHIGAN_BBOX = "-90.6,41.6,-82.1,48.3";
/** Nominatim viewbox: left,top,right,bottom */
const MICHIGAN_VIEWBOX = "-90.6,48.3,-82.1,41.6";

/**
 * Michigan-only address suggestions.
 * Photon for fast street autocomplete; Nominatim for house-number lookups
 * (Photon often misses house points like 3258 Primrose Lane).
 */
export async function suggestAddresses(query: string): Promise<AddressSuggestion[]> {
  const trimmed = query.trim().replace(/\s+/g, " ");
  if (trimmed.length < 3) return [];

  const key = `mi:v2:${normalizeAddress(trimmed)}`;
  const cached = suggestCache.get(key);
  if (cached && Date.now() - cached.at < SUGGEST_TTL_MS) {
    return cached.suggestions;
  }

  const parsed = parseHouseStreet(trimmed);
  const photonQuery = parsed
    ? `${parsed.house} ${parsed.street} Michigan`
    : /\b(mi|michigan)\b/i.test(trimmed)
      ? trimmed
      : `${trimmed} Michigan`;

  const photon = await photonSuggest(photonQuery);
  let suggestions = [...photon];

  if (parsed) {
    const nominatim = await nominatimSuggestHouse(parsed, trimmed);
    suggestions = [...nominatim, ...suggestions];

    // If Photon only returned the street, still offer house+street synthesised
    // labels so typing a number always yields a pickable MI suggestion.
    if (!suggestions.some((item) => item.label.toLowerCase().startsWith(parsed.house.toLowerCase()))) {
      suggestions = [...synthesizeHouseOnStreets(parsed, photon), ...suggestions];
    }
  }

  const deduped = dedupeSuggestions(suggestions).filter((item) => {
    const [minLon, minLat, maxLon, maxLat] = MICHIGAN_BBOX.split(",").map(Number);
    return item.lng >= minLon && item.lng <= maxLon && item.lat >= minLat && item.lat <= maxLat;
  });

  deduped.sort((a, b) => Number(/^\d/.test(b.label)) - Number(/^\d/.test(a.label)));
  const limited = deduped.slice(0, 5);
  suggestCache.set(key, { at: Date.now(), suggestions: limited });
  return limited;
}

async function photonSuggest(query: string): Promise<AddressSuggestion[]> {
  const wait = Math.max(0, 350 - (Date.now() - lastPhotonAt));
  if (wait > 0) await sleep(wait);
  lastPhotonAt = Date.now();

  const url = new URL("https://photon.komoot.io/api/");
  url.searchParams.set("q", query);
  url.searchParams.set("limit", "15");
  url.searchParams.set("lang", "en");
  url.searchParams.set("lat", String(STORE_LOCATION.lat));
  url.searchParams.set("lon", String(STORE_LOCATION.lng));
  url.searchParams.set("bbox", MICHIGAN_BBOX);

  try {
    const response = await fetch(url, {
      headers: {
        Accept: "application/json",
        "User-Agent": "FrediPizzaGrok/1.0 (local pizza shop demo; contact: shop@localhost)",
      },
      cache: "no-store",
      signal: AbortSignal.timeout(8000),
    });
    if (!response.ok) return [];
    const payload: unknown = await response.json();
    if (!isRecord(payload) || !Array.isArray(payload.features)) return [];

    const suggestions: AddressSuggestion[] = [];
    for (const feature of payload.features) {
      if (!isRecord(feature)) continue;
      const geometry = isRecord(feature.geometry) ? feature.geometry : null;
      const properties = isRecord(feature.properties) ? feature.properties : null;
      if (!geometry || !properties || !Array.isArray(geometry.coordinates)) continue;
      const lng = Number(geometry.coordinates[0]);
      const lat = Number(geometry.coordinates[1]);
      if (!Number.isFinite(lat) || !Number.isFinite(lng)) continue;
      if (!isMichiganResult(properties, lat, lng)) continue;

      const label = formatPhotonLabel(properties);
      if (!label) continue;
      const type = typeof properties.type === "string" ? properties.type : "";
      if (VAGUE_PLACE_TYPES.has(type) && typeof properties.housenumber !== "string") {
        continue;
      }

      const osmId = properties.osm_id;
      const osmType = typeof properties.osm_type === "string" ? properties.osm_type : "x";
      suggestions.push({
        id: `${osmType}-${String(osmId ?? `${lat},${lng}`)}`,
        label,
        lat,
        lng,
      });
    }
    return suggestions;
  } catch {
    return [];
  }
}

async function nominatimSuggestHouse(
  parsed: { house: string; street: string },
  original: string,
): Promise<AddressSuggestion[]> {
  const queries = [
    `${parsed.house} ${parsed.street}, Michigan`,
    original,
    /\b(mi|michigan)\b/i.test(original) ? null : `${original}, Michigan`,
  ].filter((value, index, list): value is string => Boolean(value) && list.indexOf(value) === index);

  const out: AddressSuggestion[] = [];
  for (const q of queries) {
    const rows = await nominatimSearch(q);
    for (const row of rows) out.push(row);
    if (out.length > 0) break;
  }
  return out;
}

async function nominatimSearch(query: string): Promise<AddressSuggestion[]> {
  const wait = Math.max(0, 1100 - (Date.now() - lastNominatimAt));
  if (wait > 0) await sleep(wait);
  lastNominatimAt = Date.now();

  const url = new URL("https://nominatim.openstreetmap.org/search");
  url.searchParams.set("format", "json");
  url.searchParams.set("addressdetails", "1");
  url.searchParams.set("limit", "5");
  url.searchParams.set("countrycodes", "us");
  url.searchParams.set("viewbox", MICHIGAN_VIEWBOX);
  url.searchParams.set("q", query);

  try {
    const response = await fetch(url, {
      headers: {
        Accept: "application/json",
        "User-Agent": "FrediPizzaGrok/1.0 (local pizza shop demo; contact: shop@localhost)",
      },
      cache: "no-store",
      signal: AbortSignal.timeout(8000),
    });
    if (!response.ok) return [];
    const payload: unknown = await response.json();
    if (!Array.isArray(payload)) return [];

    const suggestions: AddressSuggestion[] = [];
    for (const row of payload) {
      if (!isRecord(row)) continue;
      const lat = Number(row.lat);
      const lng = Number(row.lon);
      if (!Number.isFinite(lat) || !Number.isFinite(lng)) continue;
      const address = isRecord(row.address) ? row.address : {};
      const state = str(address.state);
      if (state && state.toLowerCase() !== "michigan") continue;
      if (!isMichiganResult({ ...address, state: state || "Michigan", countrycode: "us" }, lat, lng)) {
        continue;
      }
      if (!isPreciseGeocode(row)) continue;

      const label =
        formatNominatimLabel(address) ||
        (typeof row.display_name === "string" ? simplifyDisplayName(row.display_name) : null);
      if (!label) continue;

      const placeId = row.place_id;
      suggestions.push({
        id: `nom-${String(placeId ?? `${lat},${lng}`)}`,
        label,
        lat,
        lng,
      });
    }
    return suggestions;
  } catch {
    return [];
  }
}

function parseHouseStreet(query: string): { house: string; street: string } | null {
  const match = query.match(/^(\d+[A-Za-z]?)\s+([^,]+?)(?:,|$)/);
  if (!match) return null;
  const house = match[1]?.trim() ?? "";
  let street = (match[2] ?? "").trim();
  street = street
    .replace(/\b(mi|michigan)\b/gi, "")
    .replace(/\b\d{5}(?:-\d{4})?\b/g, "")
    .replace(/\s+/g, " ")
    .trim();
  // Drop trailing city-ish tokens when present without comma ("Lane Ypsilanti").
  const parts = street.split(" ");
  if (parts.length >= 3) {
    const last = parts[parts.length - 1]?.toLowerCase() ?? "";
    const streetSuffixes = new Set([
      "st",
      "street",
      "ave",
      "avenue",
      "rd",
      "road",
      "ln",
      "lane",
      "dr",
      "drive",
      "ct",
      "court",
      "blvd",
      "way",
      "pl",
      "place",
      "ter",
      "terrace",
      "cir",
      "circle",
    ]);
    if (!streetSuffixes.has(last)) {
      // Keep through last street suffix if present.
      let cut = -1;
      for (let i = 0; i < parts.length; i += 1) {
        if (streetSuffixes.has(parts[i]!.toLowerCase())) cut = i;
      }
      if (cut >= 0) street = parts.slice(0, cut + 1).join(" ");
    }
  }
  if (!house || street.length < 3) return null;
  return { house, street };
}

function synthesizeHouseOnStreets(
  parsed: { house: string; street: string },
  photon: AddressSuggestion[],
): AddressSuggestion[] {
  const want = normalizeStreet(parsed.street);
  const out: AddressSuggestion[] = [];
  for (const item of photon) {
    const labelStreet = item.label.replace(/^\d+\s+/, "").split(",")[0]?.trim() ?? "";
    if (!streetsMatch(want, normalizeStreet(labelStreet))) continue;
    const rest = item.label.includes(",") ? item.label.slice(item.label.indexOf(",")) : ", Michigan";
    const label = `${parsed.house} ${labelStreet}${rest}`.replace(/\s+,/g, ",");
    out.push({
      id: `syn-${item.id}-${parsed.house}`,
      label,
      lat: item.lat,
      lng: item.lng,
    });
  }
  return out;
}

function normalizeStreet(value: string): string {
  return value
    .toLowerCase()
    .replace(/\./g, "")
    .replace(/\blane\b/g, "ln")
    .replace(/\bstreet\b/g, "st")
    .replace(/\bavenue\b/g, "ave")
    .replace(/\broad\b/g, "rd")
    .replace(/\bdrive\b/g, "dr")
    .replace(/\s+/g, " ")
    .trim();
}

function streetsMatch(a: string, b: string): boolean {
  if (!a || !b) return false;
  return a === b || a.includes(b) || b.includes(a);
}

function formatNominatimLabel(address: Record<string, unknown>): string | null {
  const house = str(address.house_number);
  const street = str(address.road) || str(address.pedestrian);
  const city =
    str(address.city) ||
    str(address.town) ||
    str(address.village) ||
    str(address.municipality) ||
    str(address.suburb);
  const state = str(address.state) || "Michigan";
  const postcode = str(address.postcode);
  const line1 = [house, street].filter(Boolean).join(" ").trim();
  if (!line1) return null;
  return [line1, city, state, postcode].filter(Boolean).join(", ").replace(/\s+,/g, ",");
}

function simplifyDisplayName(display: string): string {
  return display
    .split(",")
    .map((part) => part.trim())
    .filter((part) => !/^united states$/i.test(part) && !/county$/i.test(part))
    .slice(0, 4)
    .join(", ");
}

function dedupeSuggestions(items: AddressSuggestion[]): AddressSuggestion[] {
  const seen = new Set<string>();
  const out: AddressSuggestion[] = [];
  for (const item of items) {
    const key = normalizeAddress(item.label);
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(item);
  }
  return out;
}

function isMichiganResult(
  properties: Record<string, unknown>,
  lat: number,
  lng: number,
): boolean {
  const state = str(properties.state).toLowerCase();
  if (state === "michigan" || state === "mi") return true;
  if (state && state !== "michigan" && state !== "mi") return false;

  // No state field — fall back to Michigan bbox + US country when present.
  const country = str(properties.country).toLowerCase();
  const countryCode = str(properties.countrycode).toLowerCase();
  if (country && !country.includes("united states") && country !== "usa" && country !== "us") {
    return false;
  }
  if (countryCode && countryCode !== "us") return false;

  const [minLon, minLat, maxLon, maxLat] = MICHIGAN_BBOX.split(",").map(Number);
  return lng >= minLon && lng <= maxLon && lat >= minLat && lat <= maxLat;
}

function formatPhotonLabel(properties: Record<string, unknown>): string | null {
  const house = str(properties.housenumber);
  const street = str(properties.street) || str(properties.name);
  const city = str(properties.city) || str(properties.town) || str(properties.village) || str(properties.municipality);
  const state = str(properties.state);
  const postcode = str(properties.postcode);

  const line1 = [house, street].filter(Boolean).join(" ").trim();
  if (!line1 && !city) return null;

  const locality = [city, state].filter(Boolean).join(", ");
  const parts = [line1 || str(properties.name), locality, postcode].filter(Boolean);
  const label = parts.join(", ").replace(/\s+,/g, ",").trim();
  return label.length >= 8 ? label : null;
}

function str(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
