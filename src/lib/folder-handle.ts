// Remembers the picked folder between visits. Only Chrome and Edge (File System
// Access API) can do this; other browsers ask for the folder again each visit.

type PermissionMode = { mode: "read" | "readwrite" };
type PermissionedHandle = FileSystemDirectoryHandle & {
  queryPermission?: (options: PermissionMode) => Promise<PermissionState>;
  requestPermission?: (options: PermissionMode) => Promise<PermissionState>;
};
type PickerWindow = Window & {
  showDirectoryPicker?: (options?: { id?: string; mode?: "read" | "readwrite" }) => Promise<FileSystemDirectoryHandle>;
};

const DB_NAME = "course-library";
const STORE = "handles";
const KEY = "library";

export function canRememberFolder(): boolean {
  return typeof window !== "undefined" && typeof (window as PickerWindow).showDirectoryPicker === "function";
}

/** Opens the folder picker. Resolves to null if the user cancels. */
export async function pickFolder(): Promise<FileSystemDirectoryHandle | null> {
  try {
    return (await (window as PickerWindow).showDirectoryPicker!({ id: "course-library", mode: "read" })) ?? null;
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError") return null;
    throw error;
  }
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(STORE);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function withStore<T>(mode: IDBTransactionMode, run: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await openDb();
  try {
    return await new Promise<T>((resolve, reject) => {
      const request = run(db.transaction(STORE, mode).objectStore(STORE));
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
  } finally {
    db.close();
  }
}

export async function saveFolder(handle: FileSystemDirectoryHandle): Promise<void> {
  await withStore("readwrite", (store) => store.put(handle, KEY));
}

export async function loadFolder(): Promise<FileSystemDirectoryHandle | null> {
  try {
    return ((await withStore("readonly", (store) => store.get(KEY))) as FileSystemDirectoryHandle | undefined) ?? null;
  } catch {
    return null;
  }
}

export async function forgetFolder(): Promise<void> {
  try {
    await withStore("readwrite", (store) => store.delete(KEY));
  } catch {
    // Nothing saved.
  }
}

/** "granted" if the folder can be read now, "prompt" if the user must allow it again (needs a click). */
export async function folderPermission(handle: FileSystemDirectoryHandle): Promise<PermissionState> {
  const h = handle as PermissionedHandle;
  return h.queryPermission ? h.queryPermission({ mode: "read" }) : "granted";
}

/** Asks the browser to allow reading the folder again. Must run from a click. */
export async function requestFolderPermission(handle: FileSystemDirectoryHandle): Promise<boolean> {
  const h = handle as PermissionedHandle;
  if (!h.requestPermission) return true;
  return (await h.requestPermission({ mode: "read" })) === "granted";
}
