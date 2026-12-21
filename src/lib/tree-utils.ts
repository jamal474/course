import type { TreeNode, VideoNode, VideoProgress } from "./types";

/** Returns a new tree with the given video's progress replaced, recomputing folder aggregates along the path. */
export function applyProgress(
  nodes: TreeNode[],
  videoPath: string,
  progress: VideoProgress,
): TreeNode[] {
  return nodes.map((node) => {
    if (node.type === "video") {
      return node.path === videoPath ? { ...node, progress } : node;
    }
    if (videoPath === node.path || !videoPath.startsWith(`${node.path}/`)) {
      return node;
    }
    const children = applyProgress(node.children, videoPath, progress);
    let completedVideos = 0;
    for (const child of children) {
      completedVideos +=
        child.type === "video"
          ? child.progress?.completed
            ? 1
            : 0
          : child.completedVideos;
    }
    return { ...node, children, completedVideos };
  });
}

/** Finds a video by path, walking only the folders on its path. */
export function findVideo(nodes: TreeNode[], videoPath: string): VideoNode | null {
  for (const node of nodes) {
    if (node.type === "video") {
      if (node.path === videoPath) return node;
    } else if (videoPath.startsWith(`${node.path}/`)) {
      return findVideo(node.children, videoPath);
    }
  }
  return null;
}

/** Finds every video node in document order (natural sort order already applied during scan). */
export function flattenVideos(nodes: TreeNode[]): Array<Extract<TreeNode, { type: "video" }>> {
  const out: Array<Extract<TreeNode, { type: "video" }>> = [];
  for (const node of nodes) {
    if (node.type === "video") out.push(node);
    else out.push(...flattenVideos(node.children));
  }
  return out;
}

/** Keeps only nodes whose name matches the query, plus any folder ancestors needed to reach them. */
export function filterTree(nodes: TreeNode[], query: string): TreeNode[] {
  const q = query.trim().toLowerCase();
  if (!q) return nodes;

  const filter = (list: TreeNode[]): TreeNode[] => {
    const out: TreeNode[] = [];
    for (const node of list) {
      if (node.type === "video") {
        if (node.name.toLowerCase().includes(q)) out.push(node);
      } else {
        const nameMatches = node.name.toLowerCase().includes(q);
        const children = nameMatches ? node.children : filter(node.children);
        if (nameMatches || children.length > 0) {
          out.push({ ...node, children: nameMatches ? node.children : children });
        }
      }
    }
    return out;
  };

  return filter(nodes);
}

/** Returns the folder path segments leading to a given path, e.g. "a/b/c" -> ["a", "a/b"]. */
export function ancestorPaths(targetPath: string): string[] {
  const segments = targetPath.split("/");
  const ancestors: string[] = [];
  for (let i = 1; i < segments.length; i++) {
    ancestors.push(segments.slice(0, i).join("/"));
  }
  return ancestors;
}
