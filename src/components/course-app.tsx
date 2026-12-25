"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import {
  ArrowLeft,
  PanelLeftClose,
  PanelLeftOpen,
  RefreshCw,
  Search,
  X,
} from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { Skeleton } from "@/components/ui/skeleton";
import { ThemeToggle } from "@/components/theme-toggle";
import { cn } from "@/lib/utils";
import { SidebarTree } from "@/components/sidebar-tree";
import { VideoPlayer } from "@/components/video-player";
import { CoursesGrid } from "@/components/courses-grid";
import { Logo } from "@/components/logo";
import { cleanTitle, folderTitle } from "@/lib/format";
import { ancestorPaths, applyProgress, filterTree, findVideo, flattenVideos } from "@/lib/tree-utils";
import { serverSource, type LibrarySource, type ProgressPatch } from "@/lib/library-source";
import type { FolderNode, SubtitleTrack, TreeNode, VideoProgress } from "@/lib/types";

const LAST_VIDEO_KEY = "course-app:last-video";
const LAST_COURSE_KEY = "course-app:last-course";

function defaultExpanded(nodes: TreeNode[]): Set<string> {
  const set = new Set<string>();
  for (const node of nodes) if (node.type === "folder") set.add(node.path);
  return set;
}

/**
 * Subtitle URLs for the current video. The server serves them directly; the browser-only
 * mode reads and converts the files first, so the tracks can arrive a moment after the video.
 */
function useSubtitleUrls(source: LibrarySource, videoPath: string | null, tracks: SubtitleTrack[]) {
  const [resolved, setResolved] = useState<{ key: string; urls: string[] } | null>(null);
  const pending = useMemo(() => tracks.map((t) => source.subtitleUrl(t.path)), [source, tracks]);
  const allReady = pending.every((u): u is string => typeof u === "string");
  useEffect(() => {
    if (allReady || !videoPath) return;
    let cancelled = false;
    Promise.all(pending.map((u) => Promise.resolve(u).catch(() => "")))
      .then((urls) => {
        if (!cancelled) setResolved({ key: videoPath, urls });
      });
    return () => {
      cancelled = true;
    };
  }, [allReady, pending, videoPath]);

  return useMemo(() => {
    const urls = allReady ? (pending as string[]) : resolved?.key === videoPath ? resolved.urls : null;
    if (!urls) return [];
    return tracks.map((t, i) => ({ ...t, url: urls[i] })).filter((t) => t.url);
  }, [allReady, pending, resolved, videoPath, tracks]);
}

const NO_TRACKS: SubtitleTrack[] = [];

export function CourseApp({
  initialTree,
  source = serverSource,
  headerActions,
  emptyState,
}: {
  initialTree: TreeNode[];
  /** Where videos, subtitles and progress come from. Defaults to the self-hosted server. */
  source?: LibrarySource;
  /** Extra buttons for the header of the course list. */
  headerActions?: ReactNode;
  /** Shown on the course list when there are no courses. */
  emptyState?: ReactNode;
}) {
  const [tree, setTree] = useState<TreeNode[]>(initialTree);
  // A new tree from the parent (a rescan or an import in the browser-only mode) replaces local state.
  const [prevInitialTree, setPrevInitialTree] = useState(initialTree);
  if (initialTree !== prevInitialTree) {
    setPrevInitialTree(initialTree);
    setTree(initialTree);
  }
  const treeRef = useRef(tree);
  const [selectedCourse, setSelectedCourse] = useState<string | null>(null);
  const [selectedPath, setSelectedPath] = useState<string | null>(null);
  const [expanded, setExpanded] = useState<Set<string>>(new Set());
  const [query, setQuery] = useState("");
  // The sidebar is a column on wide screens and a slide-over drawer on narrow ones,
  // each with its own open state so neither flashes open on load.
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [drawerOpen, setDrawerOpen] = useState(false);
  // Play as soon as the video loads: true after Next/Previous or "Up next", false after a manual pick.
  const [autoPlay, setAutoPlay] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  useEffect(() => {
    treeRef.current = tree;
  }, [tree]);

  const courses = useMemo(
    () => tree.filter((n): n is FolderNode => n.type === "folder"),
    [tree],
  );
  const currentCourse = useMemo(
    () => courses.find((c) => c.path === selectedCourse) ?? null,
    [courses, selectedCourse],
  );
  const courseVideos = useMemo(
    () => flattenVideos(currentCourse?.children ?? []),
    [currentCourse],
  );

  // Restoring the last-opened course/video from localStorage can only happen after mount
  // (it's a browser-only API and must not affect the server-rendered markup).
  /* eslint-disable react-hooks/set-state-in-effect */
  useEffect(() => {
    if (courses.length === 0) return;
    try {
      const savedCourse = localStorage.getItem(LAST_COURSE_KEY);
      if (!savedCourse) return;
      const course = courses.find((c) => c.path === savedCourse);
      if (!course) return;
      const videos = flattenVideos(course.children);
      if (videos.length === 0) return;
      const savedVideo = localStorage.getItem(LAST_VIDEO_KEY);
      const path = (savedVideo && videos.some((v) => v.path === savedVideo) ? savedVideo : videos[0].path);
      setSelectedCourse(course.path);
      setSelectedPath(path);
      setExpanded(() => {
        const next = defaultExpanded(course.children);
        for (const ancestor of ancestorPaths(path)) next.add(ancestor);
        return next;
      });
    } catch {
      // localStorage unavailable
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [courses.length > 0]);
  /* eslint-enable react-hooks/set-state-in-effect */

  const selectedVideo = useMemo(
    () => courseVideos.find((v) => v.path === selectedPath) ?? null,
    [courseVideos, selectedPath],
  );

  const openCourse = useCallback(
    (coursePath: string, videoPath?: string) => {
      const course = courses.find((c) => c.path === coursePath);
      if (!course) return;
      const videos = flattenVideos(course.children);
      let path: string | null = videos[0]?.path ?? null;
      setAutoPlay(false);
      try {
        const savedVideo = videoPath ?? localStorage.getItem(LAST_VIDEO_KEY);
        if (savedVideo && videos.some((v) => v.path === savedVideo)) path = savedVideo;
        if (path) localStorage.setItem(LAST_VIDEO_KEY, path);
        localStorage.setItem(LAST_COURSE_KEY, coursePath);
      } catch {
        // ignore
      }
      setSelectedCourse(coursePath);
      setSelectedPath(path);
      setQuery("");
      setExpanded(() => {
        const next = defaultExpanded(course.children);
        if (path) for (const ancestor of ancestorPaths(path)) next.add(ancestor);
        return next;
      });
    },
    [courses],
  );

  const backToCourses = useCallback(() => {
    setSelectedCourse(null);
    setSelectedPath(null);
    setQuery("");
  }, []);

  const toggleSidebar = useCallback(() => {
    if (window.matchMedia("(min-width: 768px)").matches) setSidebarOpen((v) => !v);
    else setDrawerOpen((v) => !v);
  }, []);

  const selectVideo = useCallback((path: string, play = false) => {
    setAutoPlay(play);
    setSelectedPath(path);
    setDrawerOpen(false);
    try {
      localStorage.setItem(LAST_VIDEO_KEY, path);
    } catch {
      // ignore
    }
    setExpanded((prev) => {
      const next = new Set(prev);
      for (const ancestor of ancestorPaths(path)) next.add(ancestor);
      return next;
    });
  }, []);

  const toggleExpand = useCallback((path: string) => {
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(path)) next.delete(path);
      else next.add(path);
      return next;
    });
  }, []);

  const setVideoProgress = useCallback(
    (path: string, patch: ProgressPatch) => {
      const existing = findVideo(treeRef.current, path)?.progress;
      const next: VideoProgress = {
        position: patch.position ?? existing?.position ?? 0,
        duration: patch.duration ?? existing?.duration ?? 0,
        completed: patch.completed ?? existing?.completed ?? false,
        updatedAt: new Date().toISOString(),
      };
      setTree((prev) => applyProgress(prev, path, next));
      source.saveProgress(path, patch, next);
    },
    [source],
  );

  const handlePlayerProgress = useCallback(
    (position: number, duration: number) => {
      if (!selectedVideo) return;
      setVideoProgress(selectedVideo.path, { position, duration });
    },
    [selectedVideo, setVideoProgress],
  );

  const handleToggleComplete = useCallback(() => {
    if (!selectedVideo) return;
    setVideoProgress(selectedVideo.path, { completed: !(selectedVideo.progress?.completed ?? false) });
  }, [selectedVideo, setVideoProgress]);

  const handleEnded = useCallback(() => {
    if (!selectedVideo) return;
    setVideoProgress(selectedVideo.path, {
      completed: true,
      position: selectedVideo.progress?.duration || undefined,
    });
  }, [selectedVideo, setVideoProgress]);

  const selectedIndex = selectedVideo ? courseVideos.findIndex((v) => v.path === selectedVideo.path) : -1;
  const prevVideo = selectedIndex > 0 ? courseVideos[selectedIndex - 1] : null;
  const nextVideo = selectedIndex >= 0 ? (courseVideos[selectedIndex + 1] ?? null) : null;
  const goPrev = useCallback(() => {
    if (prevVideo) selectVideo(prevVideo.path, true);
  }, [prevVideo, selectVideo]);
  const goNext = useCallback(() => {
    if (nextVideo) selectVideo(nextVideo.path, true);
  }, [nextVideo, selectVideo]);

  const refresh = useCallback(async () => {
    setRefreshing(true);
    try {
      const next = await source.rescan();
      if (next) setTree(next);
    } catch {
      // ignore
    } finally {
      setRefreshing(false);
    }
  }, [source]);

  const filteredTree = useMemo(
    () => filterTree(currentCourse?.children ?? [], query),
    [currentCourse, query],
  );
  const searchExpanded = useMemo(() => {
    if (!query.trim()) return expanded;
    const set = new Set(expanded);
    const collectFolders = (nodes: TreeNode[]) => {
      for (const n of nodes) {
        if (n.type === "folder") {
          set.add(n.path);
          collectFolders(n.children);
        }
      }
    };
    collectFolders(filteredTree);
    return set;
  }, [query, expanded, filteredTree]);

  const subtitles = useSubtitleUrls(source, selectedVideo?.path ?? null, selectedVideo?.subtitles ?? NO_TRACKS);
  const selectedVideoPath = selectedVideo?.path ?? null;
  const streamUrl = useMemo(() => (selectedVideoPath ? source.videoUrl(selectedVideoPath) : ""), [source, selectedVideoPath]);

  const breadcrumb = selectedVideo
    ? selectedVideo.path
        .split("/")
        .slice(1, -1)
        .map(folderTitle)
        .join(" / ")
    : "";

  if (!currentCourse) {
    return (
      <div className="flex h-dvh w-full flex-col overflow-y-auto bg-background">
        <div className="flex items-center gap-2 border-b border-border px-4 py-3">
          <Logo className="size-6 shrink-0" />
          <span className="truncate text-sm font-semibold">Course Library</span>
          <div className="ml-auto flex items-center gap-1">{headerActions}</div>
          <ThemeToggle className="size-7" />
          <Button
            variant="ghost"
            size="icon"
            className="size-7"
            onClick={refresh}
            title="Rescan video library"
            aria-label="Rescan video library"
          >
            <RefreshCw className={refreshing ? "size-3.5 animate-spin" : "size-3.5"} />
          </Button>
        </div>
        <CoursesGrid courses={courses} onOpen={openCourse} emptyState={emptyState} />
      </div>
    );
  }

  const coursePct =
    currentCourse.totalVideos > 0
      ? (currentCourse.completedVideos / currentCourse.totalVideos) * 100
      : 0;

  return (
    <div className="flex h-dvh w-full overflow-hidden bg-background">
      {drawerOpen && (
        <div
          className="fixed inset-0 z-30 bg-black/50 md:hidden"
          onClick={() => setDrawerOpen(false)}
          aria-hidden="true"
        />
      )}
      <aside
        aria-label="Course contents"
        className={cn(
          "fixed inset-y-0 left-0 z-40 flex w-[min(340px,85vw)] shrink-0 flex-col border-r border-border bg-background transition-transform",
          "md:static md:z-auto md:translate-x-0 md:transition-[width]",
          drawerOpen ? "translate-x-0" : "-translate-x-full",
          sidebarOpen ? "md:w-[340px]" : "md:w-0 md:overflow-hidden md:border-r-0",
        )}
      >
        <div className="flex items-center gap-1 border-b border-border px-2 py-2.5">
          <Button
            variant="ghost"
            size="icon"
            className="size-7 shrink-0"
            onClick={backToCourses}
            title="All courses"
            aria-label="All courses"
          >
            <ArrowLeft className="size-4" />
          </Button>
          <span className="truncate px-1 text-sm font-semibold">{folderTitle(currentCourse.name)}</span>
          <Button
            variant="ghost"
            size="icon"
            className="ml-auto size-7 shrink-0"
            onClick={refresh}
            title="Rescan video library"
            aria-label="Rescan video library"
          >
            <RefreshCw className={refreshing ? "size-3.5 animate-spin" : "size-3.5"} />
          </Button>
        </div>

        <div className="border-b border-border px-3 py-2.5">
          <div className="mb-2 flex items-center justify-between text-xs text-muted-foreground">
            <span>Course progress</span>
            <span className="font-mono tabular-nums">
              {currentCourse.completedVideos}/{currentCourse.totalVideos}
            </span>
          </div>
          <Progress value={coursePct} className="h-1.5" />
        </div>

        <div className="border-b border-border p-2">
          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search videos..."
              aria-label="Search videos"
              className="h-8 pl-8 pr-7 text-sm"
            />
            {query && (
              <button
                onClick={() => setQuery("")}
                aria-label="Clear search"
                className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
              >
                <X className="size-3.5" />
              </button>
            )}
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-2">
          {filteredTree.length === 0 ? (
            <p className="px-2 py-4 text-center text-sm text-muted-foreground">No matches.</p>
          ) : (
            <SidebarTree
              nodes={filteredTree}
              selectedPath={selectedPath}
              expanded={searchExpanded}
              onToggleExpand={toggleExpand}
              onSelectVideo={selectVideo}
            />
          )}
        </div>
      </aside>

      <main className="flex min-w-0 flex-1 flex-col">
        <div className="flex items-center gap-2 border-b border-border px-4 py-2.5">
          <Button
            variant="ghost"
            size="icon"
            className="size-7 shrink-0"
            onClick={toggleSidebar}
            aria-label="Toggle course contents"
          >
            <PanelLeftOpen className="size-4 md:hidden" />
            {sidebarOpen ? (
              <PanelLeftClose className="hidden size-4 md:block" />
            ) : (
              <PanelLeftOpen className="hidden size-4 md:block" />
            )}
          </Button>
          {selectedVideo && <p className="truncate text-xs text-muted-foreground">{breadcrumb}</p>}
          <ThemeToggle className="ml-auto size-7 shrink-0" />
        </div>

        <div className="flex-1 overflow-y-auto p-3 sm:p-6">
          {selectedVideo ? (
            <div className="mx-auto flex max-w-4xl flex-col gap-4">
              <h1 className="text-lg font-semibold">{cleanTitle(selectedVideo.name)}</h1>
              <VideoPlayer
                video={selectedVideo}
                streamUrl={streamUrl}
                onProgress={handlePlayerProgress}
                onToggleComplete={handleToggleComplete}
                onEnded={handleEnded}
                autoPlay={autoPlay}
                subtitles={subtitles}
                prevTitle={prevVideo ? cleanTitle(prevVideo.name) : null}
                nextTitle={nextVideo ? cleanTitle(nextVideo.name) : null}
                onPrev={goPrev}
                onNext={goNext}
              />
            </div>
          ) : (
            <div className="mx-auto flex max-w-4xl flex-col gap-4">
              <Skeleton className="aspect-video w-full rounded-lg" />
              <p className="text-center text-sm text-muted-foreground">
                No videos found in this course.
              </p>
            </div>
          )}
        </div>
      </main>
    </div>
  );
}
