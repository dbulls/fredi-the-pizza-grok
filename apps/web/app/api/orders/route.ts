import { NextResponse } from "next/server";
import { wakeFredi } from "@/lib/fredi";
import { requireOps } from "@/lib/ops-auth";
import { getOrder, getSnapshot, placeOrder } from "@/lib/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const denied = requireOps(request);
  if (denied) return denied;
  return NextResponse.json(await getSnapshot(), {
    headers: { "Cache-Control": "private, no-store" },
  });
}

export async function POST(request: Request) {
  if (request.headers.get("x-shop-request") !== "1") {
    return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  }

  const body = await readJson(request);
  if (!body.ok) {
    return NextResponse.json({ error: body.error }, { status: 400 });
  }

  const placed = await placeOrder(body.value);
  if (!placed.ok) {
    return NextResponse.json({ error: placed.error }, { status: 400 });
  }

  const wake = await wakeFredi({ orderId: placed.order.id, event: "order.placed" });
  const order = (await getOrder(placed.order.id)) ?? placed.order;
  return NextResponse.json(
    { ...order, detail: wake.detail, accessToken: placed.accessToken },
    { status: 201, headers: { "Cache-Control": "private, no-store" } },
  );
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
