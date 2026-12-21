// Builds the library from a folder the user picked in the browser, either with the
// File System Access API (Chrome, Edge) or an <input webkitdirectory> (every browser).
import {
  SUBTITLE_EXTENSIONS,
  VIDEO_EXTENSIONS,
  extname,
  sortNodes,
  videoNode,
  type ScannedNode,
} from "./library-core";

/** A file found in the picked folder and its "/"-separated path inside the folder. */
export type LibraryFile = { path: string; file: File };

export type BrowserLibrary = {
  /** Name of the folder the user picked. */
  rootName: string;
  nodes: ScannedNode[];
  /** Videos and subtitle files by path. */
  files: Map<string, LibraryFile>;
};

function isHiddenPath(relPath: string): boolean {
  return relPath.split("/").some((segment) => segment.startsWith("."));
}

function isLibraryFile(name: string): boolean {
  const ext = extname(name);
  return VIDEO_EXTENSIONS.has(ext) || SUBTITLE_EXTENSIONS.has(ext);
}

/**
 * Turns a flat list of file paths into the same tree the server scanner builds:
 * hidden files and empty folders are skipped and names are sorted naturally.
 */
export function treeFromPaths(paths: string[]): ScannedNode[] {
  type Dir = { dirs: Map<string, Dir>; files: string[] };
  const root: Dir = { dirs: new Map(), files: [] };
  for (const relPath of paths) {
    if (!relPath || isHiddenPath(relPath)) continue;
    const segments = relPath.split("/").filter(Boolean);
    const fileName = segments.pop();
    if (!fileName) continue;
    let dir = root;
    for (const segment of segments) {
      let next = dir.dirs.get(segment);
      if (!next) {
        next = { dirs: new Map(), files: [] };
        dir.dirs.set(segment, next);
      }
      dir = next;
    }
    dir.files.push(fileName);
  }

  const build = (dir: Dir, relDir: string): ScannedNode[] => {
    const nodes: ScannedNode[] = [];
    for (const [name, child] of dir.dirs) {
      const relPath = relDir ? `${relDir}/${name}` : name;
      const children = build(child, relPath);
      if (children.length > 0) nodes.push({ type: "folder", name, path: relPath, children });
    }
    for (const fileName of dir.files) {
      const video = videoNode(fileName, dir.files, relDir);
      if (video) nodes.push(video);
    }
    return sortNodes(nodes);
  };
  return build(root, "");
}

/**
 * Builds the library from the files of a picked folder. Courses are the folder's
 * subfolders; if the folder holds videos directly (the user picked one course),
 * everything becomes a single course named after the folder.
 */
export function buildBrowserLibrary(rootName: string, files: LibraryFile[]): BrowserLibrary {
  let list = files.filter((f) => isLibraryFile(f.path) && !isHiddenPath(f.path));
  let nodes = treeFromPaths(list.map((f) => f.path));
  const hasLooseVideos = nodes.some((n) => n.type === "video");
  if (hasLooseVideos) {
    list = list.map((f) => ({ ...f, path: `${rootName}/${f.path}` }));
    nodes = treeFromPaths(list.map((f) => f.path));
  }
  return { rootName, nodes, files: new Map(list.map((f) => [f.path, f])) };
}

/** Files from an <input type="file" webkitdirectory>. Their paths start with the picked folder's name. */
export function libraryFromFileList(fileList: Iterable<File>): BrowserLibrary {
  const files: LibraryFile[] = [];
  let rootName = "";
  for (const file of fileList) {
    const relative = file.webkitRelativePath || file.name;
    const slash = relative.indexOf("/");
    if (slash < 0) continue;
    rootName ||= relative.slice(0, slash);
    files.push({ path: relative.slice(slash + 1), file });
  }
  return buildBrowserLibrary(rootName || "Videos", files);
}

/** Walks a directory handle from the File System Access API. */
export async function libraryFromDirectoryHandle(handle: FileSystemDirectoryHandle): Promise<BrowserLibrary> {
  const files: Promise<LibraryFile>[] = [];
  const walk = async (dir: FileSystemDirectoryHandle, relDir: string) => {
    const subdirs: Promise<void>[] = [];
    for await (const entry of directoryEntries(dir)) {
      if (entry.name.startsWith(".")) continue;
      const relPath = relDir ? `${relDir}/${entry.name}` : entry.name;
      if (entry.kind === "directory") {
        subdirs.push(walk(entry as FileSystemDirectoryHandle, relPath));
      } else if (isLibraryFile(entry.name)) {
        const fileHandle = entry as FileSystemFileHandle;
        // getFile() only reads metadata; the video data is read when it plays.
        files.push(fileHandle.getFile().then((file) => ({ path: relPath, file })));
      }
    }
    await Promise.all(subdirs);
  };
  await walk(handle, "");
  return buildBrowserLibrary(handle.name, await Promise.all(files));
}

// The async iterator on directory handles is missing from TypeScript's DOM types.
function directoryEntries(dir: FileSystemDirectoryHandle): AsyncIterable<FileSystemHandle> {
  return (dir as unknown as { values(): AsyncIterable<FileSystemHandle> }).values();
}
