"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type ChangeEvent } from "react";
import { Download, FolderOpen, GraduationCap, Loader2, Upload, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { CourseApp } from "@/components/course-app";
import { ThemeToggle } from "@/components/theme-toggle";
import {
  libraryFromDirectoryHandle,
  libraryFromFileList,
  type BrowserLibrary,
} from "@/lib/browser-library";
import {
  loadBrowserProgress,
  mergeProgress,
  parseImport,
  saveBrowserProgress,
  toExport,
} from "@/lib/browser-progress";
import { createBrowserSource, type BrowserSource } from "@/lib/browser-source";
import {
  canRememberFolder,
  folderPermission,
  loadFolder,
  pickFolder,
  requestFolderPermission,
  saveFolder,
} from "@/lib/folder-handle";
import { withProgress } from "@/lib/library-core";
import type { ProgressMap, TreeNode } from "@/lib/types";

const LAST_FOLDER_KEY = "course-app:last-folder";
const REPO_URL = "https://github.com/jamal474/course";

type Screen =
  | { kind: "loading" }
  | { kind: "pick" }
  | { kind: "reconnect"; handle: FileSystemDirectoryHandle }
  | { kind: "scanning"; name: string }
  | { kind: "ready" };

type Loaded = {
  library: BrowserLibrary;
  /** Set when the folder came from the File System Access API and can be rescanned. */
  handle: FileSystemDirectoryHandle | null;
  source: BrowserSource;
  tree: TreeNode[];
  /** Changes when a different folder is opened, so the player starts fresh. */
  id: number;
};

function rememberFolderName(name: string) {
  try {
    localStorage.setItem(LAST_FOLDER_KEY, name);
  } catch {
    // ignore
  }
}

function downloadJson(fileName: string, data: unknown) {
  const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: "application/json" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/**
 * The hosted, browser-only version: the user picks their course folder, videos play
 * straight from disk, and progress stays in this browser. Nothing is uploaded.
 */
export function BrowserApp() {
  const [screen, setScreen] = useState<Screen>({ kind: "loading" });
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [notice, setNotice] = useState<{ text: string; error?: boolean } | null>(null);
  const [rememberSupported, setRememberSupported] = useState(true);
  const [lastFolder, setLastFolder] = useState<string | null>(null);
  const progressRef = useRef<ProgressMap>({});
  const folderInputRef = useRef<HTMLInputElement>(null);
  const importInputRef = useRef<HTMLInputElement>(null);
  const nextId = useRef(1);
  const loadedRef = useRef(loaded);

  useEffect(() => {
    loadedRef.current = loaded;
  }, [loaded]);

  useEffect(() => () => loadedRef.current?.source.dispose(), []);

  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(null), notice.error ? 8000 : 4000);
    return () => clearTimeout(timer);
  }, [notice]);

  const openLibrary = useCallback((library: BrowserLibrary, handle: FileSystemDirectoryHandle | null) => {
    rememberFolderName(library.rootName);
    setLastFolder(library.rootName);
    loadedRef.current?.source.dispose();
    const source = createBrowserSource({
      library,
      progress: progressRef,
      rescan: async () => {
        if (!handle) {
          // Without the File System Access API the folder has to be picked again.
          folderInputRef.current?.click();
          return null;
        }
        try {
          const next = await libraryFromDirectoryHandle(handle);
          source.setLibrary(next);
          const tree = withProgress(next.nodes, progressRef.current);
          setLoaded((current) => (current?.source === source ? { ...current, library: next, tree } : current));
          return tree;
        } catch {
          setNotice({ text: "Could not read the folder again. Choose it again to continue.", error: true });
          return null;
        }
      },
    });
    const next: Loaded = {
      library,
      handle,
      source,
      tree: withProgress(library.nodes, progressRef.current),
      id: nextId.current++,
    };
    loadedRef.current = next;
    setLoaded(next);
    setScreen({ kind: "ready" });
  }, []);

  const scanHandle = useCallback(
    async (handle: FileSystemDirectoryHandle) => {
      setScreen({ kind: "scanning", name: handle.name });
      try {
        openLibrary(await libraryFromDirectoryHandle(handle), handle);
      } catch {
        setNotice({ text: `Could not read "${handle.name}". Try choosing it again.`, error: true });
        setScreen({ kind: "pick" });
      }
    },
    [openLibrary],
  );

  // On load: restore progress, then reopen the remembered folder if the browser still allows it.
  useEffect(() => {
    progressRef.current = loadBrowserProgress();
    let cancelled = false;
    (async () => {
      const supported = canRememberFolder();
      let name: string | null = null;
      try {
        name = localStorage.getItem(LAST_FOLDER_KEY);
      } catch {
        // ignore
      }
      if (cancelled) return;
      setRememberSupported(supported);
      setLastFolder(name);
      const handle = supported ? await loadFolder() : null;
      if (cancelled) return;
      if (!handle) {
        setScreen({ kind: "pick" });
        return;
      }
      const permission = await folderPermission(handle).catch(() => "prompt" as const);
      if (cancelled) return;
      if (permission === "granted") void scanHandle(handle);
      else setScreen({ kind: "reconnect", handle });
    })();
    return () => {
      cancelled = true;
    };
  }, [scanHandle]);

  const chooseFolder = useCallback(async () => {
    if (!canRememberFolder()) {
      folderInputRef.current?.click();
      return;
    }
    try {
      const handle = await pickFolder();
      if (!handle) return;
      await saveFolder(handle).catch(() => {});
      await scanHandle(handle);
    } catch {
      // Some browsers expose the picker but refuse it (for example in an iframe).
      folderInputRef.current?.click();
    }
  }, [scanHandle]);

  const reconnect = useCallback(
    async (handle: FileSystemDirectoryHandle) => {
      const allowed = await requestFolderPermission(handle).catch(() => false);
      if (allowed) await scanHandle(handle);
      else setNotice({ text: "The browser didn't allow access to the folder.", error: true });
    },
    [scanHandle],
  );

  const onFolderInput = useCallback(
    (event: ChangeEvent<HTMLInputElement>) => {
      const files = event.target.files;
      if (files && files.length > 0) openLibrary(libraryFromFileList(files), null);
      event.target.value = "";
    },
    [openLibrary],
  );

  const exportProgress = useCallback(() => {
    const date = new Date().toISOString().slice(0, 10);
    downloadJson(`course-progress-${date}.json`, toExport(progressRef.current));
  }, []);

  const onImportInput = useCallback(async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    try {
      const incoming = parseImport(await file.text());
      progressRef.current = mergeProgress(progressRef.current, incoming);
      saveBrowserProgress(progressRef.current);
      setLoaded((current) =>
        current ? { ...current, tree: withProgress(current.library.nodes, progressRef.current) } : current,
      );
      const count = Object.keys(incoming).length;
      setNotice({ text: `Imported progress for ${count} video${count === 1 ? "" : "s"}.` });
    } catch (error) {
      setNotice({ text: error instanceof Error ? error.message : "Could not import that file.", error: true });
    }
  }, []);

  const headerActions = useMemo(
    () => (
      <>
        <Button variant="ghost" size="sm" className="h-7 gap-1.5 px-2 text-xs" onClick={chooseFolder} title="Choose a different folder">
          <FolderOpen className="size-3.5" />
          <span className="hidden sm:inline">Change folder</span>
        </Button>
        <Button
          variant="ghost"
          size="icon"
          className="size-7"
          onClick={exportProgress}
          title="Export progress"
          aria-label="Export progress"
        >
          <Download className="size-3.5" />
        </Button>
        <Button
          variant="ghost"
          size="icon"
          className="size-7"
          onClick={() => importInputRef.current?.click()}
          title="Import progress"
          aria-label="Import progress"
        >
          <Upload className="size-3.5" />
        </Button>
      </>
    ),
    [chooseFolder, exportProgress],
  );

  const hiddenInputs = (
    <>
      <input
        ref={folderInputRef}
        type="file"
        className="hidden"
        // React doesn't know these attributes; they make the input pick a whole folder.
        {...{ webkitdirectory: "", directory: "" }}
        multiple
        onChange={onFolderInput}
        aria-hidden="true"
        tabIndex={-1}
      />
      <input
        ref={importInputRef}
        type="file"
        accept="application/json,.json"
        className="hidden"
        onChange={onImportInput}
        aria-hidden="true"
        tabIndex={-1}
      />
    </>
  );

  const toast = notice && (
    <div
      role={notice.error ? "alert" : "status"}
      className="fixed bottom-4 left-1/2 z-50 flex max-w-[90vw] -translate-x-1/2 items-center gap-3 rounded-md border border-border bg-popover px-4 py-2.5 text-sm text-popover-foreground shadow-lg"
    >
      <span className={notice.error ? "text-destructive" : undefined}>{notice.text}</span>
      <button onClick={() => setNotice(null)} aria-label="Dismiss" className="text-muted-foreground hover:text-foreground">
        <X className="size-3.5" />
      </button>
    </div>
  );

  if (screen.kind === "ready" && loaded) {
    return (
      <>
        <CourseApp
          key={loaded.id}
          initialTree={loaded.tree}
          source={loaded.source}
          headerActions={headerActions}
          emptyState={
            <div className="max-w-md text-center text-sm text-muted-foreground">
              <p className="mb-2 font-medium text-foreground">No videos found in &ldquo;{loaded.library.rootName}&rdquo;</p>
              <p className="mb-4">
                Pick the folder that holds your courses, with each course in its own folder, or a single course folder.
              </p>
              <Button onClick={chooseFolder} className="gap-2">
                <FolderOpen className="size-4" />
                Choose another folder
              </Button>
            </div>
          }
        />
        {hiddenInputs}
        {toast}
      </>
    );
  }

  return (
    <div className="flex h-dvh w-full flex-col overflow-y-auto bg-background">
      <div className="flex items-center gap-2 border-b border-border px-4 py-3">
        <GraduationCap className="size-5 shrink-0 text-primary" />
        <span className="truncate text-sm font-semibold">Course Library</span>
        <ThemeToggle className="ml-auto size-7" />
      </div>
      <main className="flex flex-1 items-center justify-center p-6">
        <div className="w-full max-w-md text-center">
          <GraduationCap className="mx-auto mb-4 size-10 text-primary" />
          <h1 className="mb-2 text-xl font-semibold">Watch your downloaded courses</h1>
          <p className="mb-6 text-sm text-muted-foreground">
            Pick the folder that holds your course videos. They play straight from your computer and are never
            uploaded. Your progress is saved in this browser.
          </p>

          {screen.kind === "loading" && <Loader2 className="mx-auto size-5 animate-spin text-muted-foreground" />}

          {screen.kind === "scanning" && (
            <p className="flex items-center justify-center gap-2 text-sm text-muted-foreground">
              <Loader2 className="size-4 animate-spin" />
              Reading &ldquo;{screen.name}&rdquo;&hellip;
            </p>
          )}

          {screen.kind === "reconnect" && (
            <div className="flex flex-col items-center gap-3">
              <Button size="lg" className="gap-2" onClick={() => reconnect(screen.handle)}>
                <FolderOpen className="size-4" />
                Continue with &ldquo;{screen.handle.name}&rdquo;
              </Button>
              <Button variant="link" size="sm" onClick={chooseFolder}>
                Choose a different folder
              </Button>
            </div>
          )}

          {screen.kind === "pick" && (
            <div className="flex flex-col items-center gap-3">
              <Button size="lg" className="gap-2" onClick={chooseFolder}>
                <FolderOpen className="size-4" />
                {lastFolder ? `Choose “${lastFolder}” again` : "Choose course folder"}
              </Button>
              {lastFolder && (
                <p className="text-xs text-muted-foreground">Your progress from last time is still here.</p>
              )}
              {!rememberSupported && (
                <p className="text-xs text-muted-foreground">
                  This browser can&apos;t remember folders, so you&apos;ll choose it again on each visit. Chrome and
                  Edge remember it.
                </p>
              )}
              <Button
                variant="link"
                size="sm"
                className="text-xs text-muted-foreground"
                onClick={() => importInputRef.current?.click()}
              >
                Import progress from a file
              </Button>
            </div>
          )}

          <p className="mt-10 text-xs text-muted-foreground">
            Want it on your own server or another device on your network?{" "}
            <a href={REPO_URL} className="underline underline-offset-2 hover:text-foreground">
              Self-host Course Library
            </a>
            .
          </p>
        </div>
      </main>
      {hiddenInputs}
      {toast}
    </div>
  );
}

