import { NextResponse } from "next/server";
import { wakeFredi } from "@/lib/fredi";
import { getOrder, getSnapshot, placeOrder } from "@/lib/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export function GET() {
  return NextResponse.json(getSnapshot(), {
    headers: { "Cache-Control": "no-store" },
  });
}

export async function POST(request: Request) {
  const body = await readJson(request);
  if (!body.ok) {
    return NextResponse.json({ error: body.error }, { status: 400 });
  }

  const placed = placeOrder(body.value);
  if (!placed.ok) {
    return NextResponse.json({ error: placed.error }, { status: 400 });
  }

  const wake = await wakeFredi({ orderId: placed.order.id, event: "order.placed" });
  const order = getOrder(placed.order.id) ?? placed.order;
  return NextResponse.json({ ...order, detail: wake.detail }, { status: 201 });
}

async function readJson(
  request: Request,
): Promise<{ ok: true; value: unknown } | { ok: false; error: string }> {
  try {
    return { ok: true, value: await request.json() };
  } catch {
    return { ok: false, error: "Expected JSON." };
  }
}
