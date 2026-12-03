/**
 * Light guard for company mutating routes: require the ops client header.
 * GET/HEAD are open. Password sessions were removed.
 */

import { NextResponse } from "next/server";

/** Company routes. Changes require our header. */
export function requireOps(request: Request): NextResponse | null {
  if (request.method !== "GET" && request.method !== "HEAD") {
    if (request.headers.get("x-ops-request") !== "1") {
      return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
    }
  }
  return null;
}
