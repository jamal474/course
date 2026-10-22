import { NextResponse } from "next/server";
import { buildTree } from "@/lib/scan";
import { readProgress } from "@/lib/progress-store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const progress = await readProgress();
  const tree = await buildTree(progress);
  return NextResponse.json({ tree });
}
