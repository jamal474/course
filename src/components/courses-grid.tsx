"use client";

import { useMemo, type ReactNode } from "react";
import { BookOpen, ChevronRight, Play } from "lucide-react";
import { Progress } from "@/components/ui/progress";
import { cleanTitle, folderTitle } from "@/lib/format";
import { continueWatching } from "@/lib/tree-utils";
import type { FolderNode } from "@/lib/types";

export function CoursesGrid({
  courses,
  onOpen,
  emptyState,
}: {
  courses: FolderNode[];
  onOpen: (coursePath: string, videoPath?: string) => void;
  /** Replaces the default "no courses" help, which is about the self-hosted server. */
  emptyState?: ReactNode;
}) {
  const resume = useMemo(() => continueWatching(courses), [courses]);

  if (courses.length === 0) {
    if (emptyState) return <div className="flex flex-1 items-center justify-center p-6">{emptyState}</div>;
    return (
      <div className="flex flex-1 items-center justify-center p-6">
        <div className="max-w-md text-center text-sm text-muted-foreground">
          <p className="mb-2 font-medium text-foreground">No courses found</p>
          <p>
            Put each course in its own folder inside your video folder, then click rescan. To use a
            different folder, set <code className="font-mono text-xs">DATA_DIR</code> in{" "}
            <code className="font-mono text-xs">.env.local</code> and restart the server.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto w-full max-w-5xl p-4 sm:p-6">
      {resume.length > 0 && (
        <section aria-labelledby="continue-title" className="mb-8">
          <h2 id="continue-title" className="mb-3 text-sm font-semibold text-muted-foreground">
            Continue watching
          </h2>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {resume.map(({ course, video }) => {
              const pct =
                video.progress && video.progress.duration > 0
                  ? (video.progress.position / video.progress.duration) * 100
                  : 0;
              return (
                <button
                  key={course.path}
                  onClick={() => onOpen(course.path, video.path)}
                  className="group flex items-center gap-3 rounded-xl border border-border bg-card p-3 text-left transition-colors hover:border-primary/40 hover:bg-accent"
                >
                  <div className="flex size-10 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground">
                    <Play className="size-4 translate-x-px" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">{cleanTitle(video.name)}</p>
                    <p className="truncate text-xs text-muted-foreground">{folderTitle(course.name)}</p>
                    {pct > 0 && <Progress value={pct} className="mt-2 h-1" />}
                  </div>
                </button>
              );
            })}
          </div>
        </section>
      )}

      <h1 className="mb-1 text-xl font-semibold">Your courses</h1>
      <p className="mb-6 text-sm text-muted-foreground">
        {courses.length} course{courses.length === 1 ? "" : "s"} in your library
      </p>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {courses.map((course) => {
          const pct = course.totalVideos > 0 ? (course.completedVideos / course.totalVideos) * 100 : 0;
          return (
            <button
              key={course.path}
              onClick={() => onOpen(course.path)}
              className="group flex flex-col gap-3 rounded-xl border border-border bg-card p-5 text-left transition-colors hover:border-primary/40 hover:bg-accent"
            >
              <div className="flex items-start justify-between">
                <div className="flex size-10 items-center justify-center rounded-lg bg-primary/10 text-primary">
                  <BookOpen className="size-5" />
                </div>
                <ChevronRight className="size-4 text-muted-foreground transition-transform group-hover:translate-x-0.5" />
              </div>
              <div>
                <h2 className="font-medium leading-snug">{folderTitle(course.name)}</h2>
                <p className="text-xs text-muted-foreground">
                  {course.totalVideos} video{course.totalVideos === 1 ? "" : "s"}
                </p>
              </div>
              <div className="mt-auto flex flex-col gap-1.5">
                <div className="flex items-center justify-between text-xs text-muted-foreground">
                  <span>{pct === 100 ? "Completed" : "Progress"}</span>
                  <span className="font-mono tabular-nums">
                    {course.completedVideos}/{course.totalVideos}
                  </span>
                </div>
                <Progress value={pct} className="h-1.5" />
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}
