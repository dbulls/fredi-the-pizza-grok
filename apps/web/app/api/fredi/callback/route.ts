import { NextResponse } from "next/server";
import { isCallbackAuthorized } from "@/lib/fredi";
import { handleCallback, recordUnauthorizedCallback } from "@/lib/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const raw = await request.text();
  const parsed = parseJson(raw);
  const authorized = isCallbackAuthorized(request.headers.get("authorization"));

  if (!authorized) {
    if (parsed.ok) await recordUnauthorizedCallback(parsed.value);
    return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  }

  if (!parsed.ok) {
    return NextResponse.json({ error: parsed.error }, { status: 400 });
  }

  const result = await handleCallback(parsed.value);
  return NextResponse.json(result.body, { status: result.status });
}

function parseJson(raw: string): { ok: true; value: unknown } | { ok: false; error: string } {
  if (!raw.trim()) return { ok: false, error: "Expected JSON." };
  try {
    return { ok: true, value: JSON.parse(raw) as unknown };
  } catch {
    return { ok: false, error: "Expected JSON." };
  }
}
