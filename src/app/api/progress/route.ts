import { NextResponse } from "next/server";
import { readProgress, upsertProgress } from "@/lib/progress-store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const progress = await readProgress();
  return NextResponse.json({ progress });
}

type ProgressBody = {
  path?: unknown;
  position?: unknown;
  duration?: unknown;
  completed?: unknown;
};

export async function POST(request: Request) {
  const body = (await request.json()) as ProgressBody;
  const videoPath = body.path;

  if (typeof videoPath !== "string" || videoPath.length === 0) {
    return NextResponse.json({ error: "path is required" }, { status: 400 });
  }

  const update: { position?: number; duration?: number; completed?: boolean } = {};
  if (typeof body.position === "number" && Number.isFinite(body.position)) {
    update.position = Math.max(0, body.position);
  }
  if (typeof body.duration === "number" && Number.isFinite(body.duration)) {
    update.duration = Math.max(0, body.duration);
  }
  if (typeof body.completed === "boolean") {
    update.completed = body.completed;
  }

  const result = await upsertProgress(videoPath, update);
  return NextResponse.json({ progress: result });
}
