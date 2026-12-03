import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const OSRM_BASE = "https://router.project-osrm.org/route/v1/driving";

type OsrmRouteResponse = {
  code?: string;
  routes?: Array<{
    geometry?: {
      coordinates?: [number, number][];
    };
  }>;
};

/**
 * Same-origin OSRM proxy (`/api/geo/directions`) so the customer map can draw
 * street-following polylines without depending on browser CORS to OSRM.
 * Query: fromLat, fromLng, toLat, toLng. Returns { coordinates: [lat,lng][] }.
 */
export async function GET(request: Request) {
  const url = new URL(request.url);
  const from = readPoint(url, "fromLat", "fromLng");
  const to = readPoint(url, "toLat", "toLng");
  if (!from || !to) {
    return NextResponse.json(
      { error: "fromLat, fromLng, toLat, and toLng are required numbers." },
      { status: 400 },
    );
  }

  try {
    const osrmUrl = `${OSRM_BASE}/${from.lng},${from.lat};${to.lng},${to.lat}?overview=full&geometries=geojson`;
    const response = await fetch(osrmUrl, {
      headers: { Accept: "application/json" },
      cache: "no-store",
      signal: AbortSignal.timeout(8_000),
    });
    if (!response.ok) {
      return NextResponse.json(
        { error: `OSRM HTTP ${response.status}` },
        { status: 502 },
      );
    }
    const data = (await response.json()) as OsrmRouteResponse;
    const coords = data.routes?.[0]?.geometry?.coordinates;
    if (data.code !== "Ok" || !coords?.length) {
      return NextResponse.json({ error: "OSRM returned no geometry." }, { status: 502 });
    }
    const coordinates = coords.map(([lng, lat]) => [lat, lng] as [number, number]);
    return NextResponse.json(
      { coordinates },
      { headers: { "Cache-Control": "public, max-age=30" } },
    );
  } catch (error) {
    const message = error instanceof Error ? error.message : "OSRM route failed.";
    return NextResponse.json({ error: message }, { status: 502 });
  }
}

function readPoint(
  url: URL,
  latKey: string,
  lngKey: string,
): { lat: number; lng: number } | null {
  const lat = Number(url.searchParams.get(latKey));
  const lng = Number(url.searchParams.get(lngKey));
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  if (Math.abs(lat) > 90 || Math.abs(lng) > 180) return null;
  return { lat, lng };
}
