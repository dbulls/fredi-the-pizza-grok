import { NextResponse } from "next/server";
import { getMenu } from "@/lib/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  return NextResponse.json(
    { menu: await getMenu() },
    { headers: { "Cache-Control": "no-store" } },
  );
}
