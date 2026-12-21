"use client";

import { memo } from "react";
import { ChevronRight, CircleCheck, CirclePlay, Folder, FolderOpen } from "lucide-react";
import { Progress } from "@/components/ui/progress";
import { cn } from "@/lib/utils";
import { cleanTitle, folderTitle } from "@/lib/format";
import type { TreeNode } from "@/lib/types";

type SidebarTreeProps = {
  nodes: TreeNode[];
  selectedPath: string | null;
  expanded: Set<string>;
  onToggleExpand: (path: string) => void;
  onSelectVideo: (path: string) => void;
  depth?: number;
};

export function SidebarTree({
  nodes,
  selectedPath,
  expanded,
  onToggleExpand,
  onSelectVideo,
  depth = 0,
}: SidebarTreeProps) {
  return (
    <div className="flex flex-col gap-0.5">
      {nodes.map((node) =>
        node.type === "folder" ? (
          <FolderRow
            key={node.path}
            node={node}
            selectedPath={selectedPath}
            expanded={expanded}
            onToggleExpand={onToggleExpand}
            onSelectVideo={onSelectVideo}
            depth={depth}
          />
        ) : (
          <VideoRow
            key={node.path}
            name={node.name}
            path={node.path}
            selected={node.path === selectedPath}
            completed={node.progress?.completed ?? false}
            watchedRatio={
              node.progress && node.progress.duration > 0
                ? node.progress.position / node.progress.duration
                : 0
            }
            depth={depth}
            onSelect={onSelectVideo}
          />
        ),
      )}
    </div>
  );
}

// Memoized so a progress update only re-renders the rows on the changed path.
const FolderRow = memo(function FolderRow({
  node,
  selectedPath,
  expanded,
  onToggleExpand,
  onSelectVideo,
  depth,
}: {
  node: Extract<TreeNode, { type: "folder" }>;
  selectedPath: string | null;
  expanded: Set<string>;
  onToggleExpand: (path: string) => void;
  onSelectVideo: (path: string) => void;
  depth: number;
}) {
  const isOpen = expanded.has(node.path);
  const pct = node.totalVideos > 0 ? (node.completedVideos / node.totalVideos) * 100 : 0;

  return (
    <div>
      <button
        onClick={() => onToggleExpand(node.path)}
        style={{ paddingLeft: `${depth * 14 + 8}px` }}
        className="group flex w-full items-center gap-2 rounded-md py-1.5 pr-2 text-left text-sm font-medium hover:bg-accent"
      >
        <ChevronRight
          className={cn(
            "size-3.5 shrink-0 text-muted-foreground transition-transform",
            isOpen && "rotate-90",
          )}
        />
        {isOpen ? (
          <FolderOpen className="size-4 shrink-0 text-muted-foreground" />
        ) : (
          <Folder className="size-4 shrink-0 text-muted-foreground" />
        )}
        <span className="flex-1 truncate">{folderTitle(node.name)}</span>
        <span className="shrink-0 font-mono text-[11px] tabular-nums text-muted-foreground">
          {node.completedVideos}/{node.totalVideos}
        </span>
      </button>
      <div
        style={{ marginLeft: `${depth * 14 + 30}px`, marginRight: "8px" }}
        className="mb-1"
      >
        <Progress value={pct} className="h-1" />
      </div>
      {isOpen && (
        <SidebarTree
          nodes={node.children}
          selectedPath={selectedPath}
          expanded={expanded}
          onToggleExpand={onToggleExpand}
          onSelectVideo={onSelectVideo}
          depth={depth + 1}
        />
      )}
    </div>
  );
});

const VideoRow = memo(function VideoRow({
  name,
  path,
  selected,
  completed,
  watchedRatio,
  depth,
  onSelect,
}: {
  name: string;
  path: string;
  selected: boolean;
  completed: boolean;
  watchedRatio: number;
  depth: number;
  onSelect: (path: string) => void;
}) {
  const inProgress = !completed && watchedRatio > 0.02;

  return (
    <button
      onClick={() => onSelect(path)}
      style={{ paddingLeft: `${depth * 14 + 28}px` }}
      className={cn(
        "flex w-full items-center gap-2 rounded-md py-1.5 pr-2 text-left text-sm hover:bg-accent",
        selected && "bg-accent text-accent-foreground",
      )}
    >
      {completed ? (
        <CircleCheck className="size-3.5 shrink-0 text-emerald-500" />
      ) : selected ? (
        <CirclePlay className="size-3.5 shrink-0 text-primary" />
      ) : (
        <span className="relative size-3.5 shrink-0">
          <svg viewBox="0 0 16 16" className="size-3.5 -rotate-90 text-muted-foreground/30">
            <circle cx="8" cy="8" r="6.5" fill="none" stroke="currentColor" strokeWidth="2" />
            {inProgress && (
              <circle
                cx="8"
                cy="8"
                r="6.5"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                className="text-primary"
                strokeDasharray={2 * Math.PI * 6.5}
                strokeDashoffset={2 * Math.PI * 6.5 * (1 - Math.min(watchedRatio, 1))}
                strokeLinecap="round"
              />
            )}
          </svg>
        </span>
      )}
      <span className={cn("flex-1 truncate", completed && "text-muted-foreground")}>
        {cleanTitle(name)}
      </span>
    </button>
  );
});
