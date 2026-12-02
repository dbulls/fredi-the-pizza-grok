import { NextResponse } from "next/server";
import { wakeFredi } from "@/lib/fredi";
import { requireOps } from "@/lib/ops-auth";
import { getOrder, opsRequest } from "@/lib/store";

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

  const body = await readJson(request);
  if (!body.ok) {
    return NextResponse.json({ error: body.error }, { status: 400 });
  }

  const decision = await opsRequest(orderId, body.value);
  if (!decision.ok) {
    return NextResponse.json({ error: decision.error }, { status: decision.status });
  }

  const wake = decision.wake;
  if (wake.event === "delivery.updated") {
    await wakeFredi({
      orderId,
      event: wake.event,
      requestedStatus: wake.requestedStatus,
    });
  } else {
    await wakeFredi({ orderId, event: wake.event });
  }

  return NextResponse.json(await getOrder(orderId), {
    headers: { "Cache-Control": "private, no-store" },
  });
}

async function readOrderId(context: RouteContext): Promise<string> {
  const params = context.params ? await context.params : null;
  const id = params?.id;
  return typeof id === "string" ? id : "";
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
