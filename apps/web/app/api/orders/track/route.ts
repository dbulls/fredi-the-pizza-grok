import { NextResponse } from "next/server";
import { readOrderByNumber } from "@/lib/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Public order-number lookup for anyone with the short code. */
export async function GET(request: Request) {
  const url = new URL(request.url);
  const number = (url.searchParams.get("number") ?? "").trim().toUpperCase();
  if (!/^F[A-Z0-9]{5}$/.test(number)) {
    return NextResponse.json({ error: "Enter a valid order number (for example F7K2M9)." }, { status: 400 });
  }

  const found = await readOrderByNumber(number);
  if (!found) {
    return NextResponse.json({ error: "No order with that number." }, { status: 404 });
  }

  return NextResponse.json(
    { ...found.order, detail: found.detail },
    { headers: { "Cache-Control": "private, no-store" } },
  );
}
