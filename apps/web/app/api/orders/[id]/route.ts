import { NextResponse } from "next/server";
import { readCustomerOrder } from "@/lib/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type RouteContext = {
  params: Promise<{ id: string }>;
};

export async function GET(request: Request, context: RouteContext) {
  const params = context.params ? await context.params : null;
  const orderId = typeof params?.id === "string" ? params.id : "";
  const token = request.headers.get("x-order-token") ?? "";
  if (orderId.length === 0 || orderId.length > 80 || token.length === 0 || token.length > 128) {
    return NextResponse.json({ error: "Unknown order." }, { status: 404 });
  }

  const found = await readCustomerOrder(orderId, token);
  if (!found) {
    return NextResponse.json({ error: "Unknown order." }, { status: 404 });
  }

  return NextResponse.json(
    { ...found.order, detail: found.detail },
    { headers: { "Cache-Control": "private, no-store" } },
  );
}
