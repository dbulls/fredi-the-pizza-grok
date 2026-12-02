/**
 * Password session for the company pages.
 * The password stays in OPS_PASSWORD. The cookie is an HMAC, not the password.
 */

import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";

const COOKIE = "ops_session";
const MAX_AGE_SEC = 12 * 60 * 60;

export function opsPasswordConfigured(): boolean {
  return readOpsPassword().length > 0;
}

export function passwordMatches(input: string): boolean {
  const expected = readOpsPassword();
  if (!expected || input.length === 0 || input.length > 200) return false;
  const given = createHash("sha256").update(input).digest();
  const required = createHash("sha256").update(expected).digest();
  return timingSafeEqual(given, required);
}

export function readOpsSession(request: Request): boolean {
  const password = readOpsPassword();
  if (!password) return false;
  const token = readCookie(request, COOKIE);
  if (!token) return false;
  const parts = token.split(".");
  if (parts.length !== 3) return false;
  const exp = Number(parts[0]);
  const fingerprint = parts[1] ?? "";
  const signature = parts[2] ?? "";
  if (!Number.isFinite(exp)) return false;
  const now = Date.now();
  if (exp < now || exp > now + MAX_AGE_SEC * 1000) return false;
  if (fingerprint !== passwordFingerprint(password)) return false;
  const expected = createHmac("sha256", password).update(`${parts[0]}.${fingerprint}`).digest("base64url");
  const left = Buffer.from(signature);
  const right = Buffer.from(expected);
  if (left.length !== right.length) return false;
  return timingSafeEqual(left, right);
}

export function issueSessionCookie(request: Request): string {
  const password = readOpsPassword();
  const exp = Date.now() + MAX_AGE_SEC * 1000;
  const fingerprint = passwordFingerprint(password);
  const body = `${exp}.${fingerprint}`;
  const signature = createHmac("sha256", password).update(body).digest("base64url");
  return cookieHeader(request, `${body}.${signature}`, MAX_AGE_SEC);
}

export function clearSessionCookie(request: Request): string {
  return cookieHeader(request, "", 0);
}

/** Company routes. GET relies on the cookie. Changes also require our header. */
export function requireOps(request: Request): NextResponse | null {
  if (request.method !== "GET" && request.method !== "HEAD") {
    if (request.headers.get("x-ops-request") !== "1") {
      return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
    }
  }
  if (!readOpsSession(request)) {
    return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  }
  return null;
}

function readOpsPassword(): string {
  return (process.env.OPS_PASSWORD ?? "").trim();
}

function passwordFingerprint(password: string): string {
  return createHash("sha256").update(password).digest("hex").slice(0, 32);
}

function cookieHeader(request: Request, token: string, maxAge: number): string {
  const secure = cookieSecure(request) ? "; Secure" : "";
  return `${COOKIE}=${encodeURIComponent(token)}; HttpOnly; Path=/; SameSite=Lax; Max-Age=${maxAge}${secure}`;
}

function cookieSecure(request: Request): boolean {
  const forwarded = request.headers.get("x-forwarded-proto")?.split(",")[0]?.trim();
  if (forwarded) return forwarded === "https";
  return new URL(request.url).protocol === "https:";
}

function readCookie(request: Request, name: string): string | null {
  const header = request.headers.get("cookie");
  if (!header) return null;
  for (const part of header.split(";")) {
    const [rawName, ...rest] = part.trim().split("=");
    if (rawName !== name) continue;
    try {
      return decodeURIComponent(rest.join("="));
    } catch {
      return null;
    }
  }
  return null;
}
