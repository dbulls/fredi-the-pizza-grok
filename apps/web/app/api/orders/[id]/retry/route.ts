import { NextResponse } from "next/server";
import { wakeFredi } from "@/lib/fredi";
import { requireOps } from "@/lib/ops-auth";
import { getOrder, retryRequest } from "@/lib/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type RouteContext = {
  params: Promise<{ id: string }>;
};

export async function POST(request: Request, context: RouteContext) {
  const denied = requireOps(request);
  if (denied) return denied;

  const orderId = await readOrderId(context);
  if (!orderId) {
    return NextResponse.json({ error: "Unknown order." }, { status: 404 });
  }

  const decision = await retryRequest(orderId);
  if (!decision.ok) {
    return NextResponse.json({ error: decision.error }, { status: decision.status });
  }

  await wakeFredi({ orderId, event: decision.event });
  const order = await getOrder(orderId);
  return NextResponse.json(order, { headers: { "Cache-Control": "private, no-store" } });
}

async function readOrderId(context: RouteContext): Promise<string> {
  const params = context.params ? await context.params : null;
  const id = params?.id;
  return typeof id === "string" ? id : "";
}
