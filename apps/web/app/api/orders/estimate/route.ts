import { NextResponse } from "next/server";
import {
  geocodeAddress,
  looksLikeStreetAddress,
  MAX_DELIVERY_MILES,
  haversineMiles,
  STORE_LOCATION,
  type LatLng,
} from "@/lib/geo";
import { estimateCheckoutEta } from "@/lib/store";
import type { Fulfillment } from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Pre-checkout ETA: cook queue + travel (when delivery address geocodes).
 * Query: fulfillment=delivery|pickup, address=…, optional lat/lng from address pick.
 */
export async function GET(request: Request) {
  const url = new URL(request.url);
  const fulfillment = parseFulfillment(url.searchParams.get("fulfillment"));
  if (!fulfillment) {
    return NextResponse.json({ error: "fulfillment must be delivery or pickup." }, { status: 400 });
  }

  if (fulfillment === "pickup") {
    const estimate = await estimateCheckoutEta("pickup", null);
    return NextResponse.json(estimate, {
      headers: { "Cache-Control": "private, no-store" },
    });
  }

  const address = (url.searchParams.get("address") ?? "").trim();
  const latParam = url.searchParams.get("lat");
  const lngParam = url.searchParams.get("lng");
  const lat = latParam !== null ? Number(latParam) : NaN;
  const lng = lngParam !== null ? Number(lngParam) : NaN;

  let point: LatLng | null = null;
  if (Number.isFinite(lat) && Number.isFinite(lng)) {
    point = { lat, lng };
  } else {
    const shape = looksLikeStreetAddress(address);
    if (!shape.ok) {
      return NextResponse.json({ error: shape.error }, { status: 400 });
    }
    const found = await geocodeAddress(address);
    if (!found) {
      return NextResponse.json(
        { error: "Could not locate that address for an estimate yet." },
        { status: 400 },
      );
    }
    point = found.point;
  }

  const miles = haversineMiles(STORE_LOCATION, point);
  if (miles > MAX_DELIVERY_MILES) {
    return NextResponse.json(
      {
        error: `That address is about ${miles.toFixed(1)} miles away. Delivery is limited to ${MAX_DELIVERY_MILES} miles from the shop.`,
      },
      { status: 400 },
    );
  }

  const estimate = await estimateCheckoutEta("delivery", point);
  return NextResponse.json(
    { ...estimate, miles: Number(miles.toFixed(1)) },
    { headers: { "Cache-Control": "private, no-store" } },
  );
}

function parseFulfillment(value: string | null): Fulfillment | null {
  if (value === "delivery" || value === "pickup") return value;
  return null;
}
