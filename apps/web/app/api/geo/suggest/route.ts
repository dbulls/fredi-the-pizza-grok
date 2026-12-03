import { NextResponse } from "next/server";
import { suggestAddresses } from "@/lib/geo";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Debounced client calls hit this; Photon does the OSM autocomplete. */
export async function GET(request: Request) {
  const url = new URL(request.url);
  const q = (url.searchParams.get("q") ?? "").trim();
  if (q.length < 3 || q.length > 160) {
    return NextResponse.json(
      { suggestions: [] },
      { headers: { "Cache-Control": "private, no-store" } },
    );
  }

  const suggestions = await suggestAddresses(q);
  return NextResponse.json(
    { suggestions },
    { headers: { "Cache-Control": "private, no-store" } },
  );
}
