import { NextResponse } from "next/server";
import { readProgress, upsertProgress } from "@/lib/progress-store";
import { isKnownVideo } from "@/lib/scan";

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

const MAX_BODY_BYTES = 8 * 1024;

export async function POST(request: Request) {
  const text = await request.text();
  if (text.length > MAX_BODY_BYTES) {
    return NextResponse.json({ error: "body too large" }, { status: 413 });
  }
  let body: ProgressBody;
  try {
    body = JSON.parse(text) as ProgressBody;
  } catch {
    return NextResponse.json({ error: "invalid JSON" }, { status: 400 });
  }
  const videoPath = body?.path;

  if (typeof videoPath !== "string" || videoPath.length === 0) {
    return NextResponse.json({ error: "path is required" }, { status: 400 });
  }
  if (!(await isKnownVideo(videoPath))) {
    return NextResponse.json({ error: "unknown video" }, { status: 404 });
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
