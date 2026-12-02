import { NextResponse } from "next/server";
import { requireOps } from "@/lib/ops-auth";
import { getScheduleView, setDriverSchedule } from "@/lib/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const denied = requireOps(request);
  if (denied) return denied;
  return NextResponse.json(await getScheduleView(), {
    headers: { "Cache-Control": "private, no-store" },
  });
}

export async function POST(request: Request) {
  const denied = requireOps(request);
  if (denied) return denied;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Expected JSON." }, { status: 400 });
  }

  const result = await setDriverSchedule(body);
  if (!result.ok) {
    return NextResponse.json({ error: result.error }, { status: 400 });
  }
  return NextResponse.json(result.view);
}
