import { NextResponse } from "next/server";
import { buildTree } from "@/lib/scan";
import { readProgress } from "@/lib/progress-store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Returns the library tree. `?refresh=1` rescans the disk instead of using the cached scan. */
export async function GET(request: Request) {
  const refresh = new URL(request.url).searchParams.get("refresh") === "1";
  const progress = await readProgress();
  const tree = await buildTree(progress, { refresh });
  return NextResponse.json({ tree });
}
