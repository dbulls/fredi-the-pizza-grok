import { NextResponse } from "next/server";
import {
  clearSessionCookie,
  issueSessionCookie,
  opsPasswordConfigured,
  passwordMatches,
  readOpsSession,
} from "@/lib/ops-auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const WINDOW_MS = 15 * 60 * 1000;
const MAX_ATTEMPTS = 8;

const attempts = new Map<string, { count: number; reset: number }>();

export function GET(request: Request) {
  return NextResponse.json(
    { ok: readOpsSession(request) },
    { headers: { "Cache-Control": "private, no-store" } },
  );
}

export async function POST(request: Request) {
  if (request.headers.get("x-ops-request") !== "1") {
    return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  }
  if (!opsPasswordConfigured()) {
    return NextResponse.json({ error: "Ops sign-in is not configured." }, { status: 503 });
  }
  if (locked(clientKey(request))) {
    return NextResponse.json({ error: "Too many attempts. Wait and try again." }, { status: 429 });
  }

  let password = "";
  try {
    const body: unknown = await request.json();
    if (body && typeof body === "object" && "password" in body && typeof body.password === "string") {
      password = body.password;
    }
  } catch {
    password = "";
  }

  if (!passwordMatches(password)) {
    recordFailure(clientKey(request));
    return NextResponse.json({ error: "Wrong password." }, { status: 401 });
  }

  clearFailures(clientKey(request));
  const response = NextResponse.json({ ok: true }, { headers: { "Cache-Control": "private, no-store" } });
  response.headers.set("Set-Cookie", issueSessionCookie(request));
  return response;
}

export function DELETE(request: Request) {
  if (request.headers.get("x-ops-request") !== "1") {
    return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  }
  const response = NextResponse.json({ ok: true });
  response.headers.set("Set-Cookie", clearSessionCookie(request));
  return response;
}

function clientKey(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "";
  return (forwarded || "unknown").slice(0, 80);
}

function locked(key: string): boolean {
  const entry = attempts.get(key);
  if (!entry) return false;
  if (entry.reset <= Date.now()) {
    attempts.delete(key);
    return false;
  }
  return entry.count >= MAX_ATTEMPTS;
}

function recordFailure(key: string): void {
  const now = Date.now();
  const entry = attempts.get(key);
  if (!entry || entry.reset <= now) {
    attempts.set(key, { count: 1, reset: now + WINDOW_MS });
  } else {
    entry.count += 1;
  }
  if (attempts.size > 500) {
    for (const [stored, value] of attempts) {
      if (value.reset <= now) attempts.delete(stored);
    }
  }
}

function clearFailures(key: string): void {
  attempts.delete(key);
}
