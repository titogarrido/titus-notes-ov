import type { DownloadEvent } from "@tauri-apps/plugin-updater";

export const UPDATE_CHECK_STORAGE_KEY = "titus-app-update-check";
const RETRY_DELAY_MS = 60 * 60 * 1000;

export type UpdateStatus =
  | { kind: "idle" | "checking" | "uptodate" }
  | { kind: "available"; version: string; notes?: string }
  | { kind: "downloading"; progress: number; total: number; version: string }
  | { kind: "ready"; version: string }
  | { kind: "error"; message: string };

interface UpdateCandidate {
  version: string;
  body?: string;
  downloadAndInstall: (onEvent: (event: DownloadEvent) => void) => Promise<void>;
  close: () => Promise<void>;
}

interface CheckCache {
  currentVersion: string;
  checkedAt: number;
  available?: { version: string; notes?: string };
}

interface UpdaterOptions {
  currentVersion: string;
  storage: Pick<Storage, "getItem" | "setItem">;
  check: () => Promise<UpdateCandidate | null>;
  prepareToExit: () => Promise<void>;
  relaunch: () => Promise<void>;
  onState: (status: UpdateStatus) => void;
  now?: () => number;
}

const sameDay = (left: number, right: number) => {
  const a = new Date(left);
  const b = new Date(right);
  return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
};

/** Shared by the daily notice and the manual updater in Settings. */
export function createAppUpdater(options: UpdaterOptions) {
  const now = options.now ?? Date.now;
  let cache: CheckCache | undefined;
  try {
    const parsed = JSON.parse(options.storage.getItem(UPDATE_CHECK_STORAGE_KEY) || "null");
    if (parsed?.currentVersion === options.currentVersion &&
        Number.isFinite(parsed.checkedAt) && parsed.checkedAt > 0 && parsed.checkedAt <= now()) {
      cache = {
        currentVersion: parsed.currentVersion,
        checkedAt: parsed.checkedAt,
        available: typeof parsed.available?.version === "string" && parsed.available.version !== options.currentVersion
          ? { version: parsed.available.version, notes: typeof parsed.available.notes === "string" ? parsed.available.notes : undefined }
          : undefined,
      };
    }
  } catch { /* A missing/corrupt preference must not disable update checks. */ }

  let status: UpdateStatus = cache?.available ? { kind: "available", ...cache.available } : { kind: "idle" };
  let pending: UpdateCandidate | null = null;
  let operation: Promise<void> | null = null;
  let lastAttemptAt: number | undefined;
  let disposed = false;
  const publish = (next: UpdateStatus) => {
    status = next;
    if (!disposed) options.onState(next);
  };
  const close = async (update: UpdateCandidate | null) => {
    try { await update?.close(); } catch { /* Resource may already have been released. */ }
  };

  const checkForUpdates = (force = false): Promise<void> => {
    if (disposed || status.kind === "ready") return Promise.resolve();
    if (operation) return operation;
    const time = now();
    if (!force && cache && cache.checkedAt <= time && sameDay(cache.checkedAt, time)) return Promise.resolve();
    if (!force && lastAttemptAt !== undefined && time >= lastAttemptAt && time - lastAttemptAt < RETRY_DELAY_MS) return Promise.resolve();
    lastAttemptAt = time;
    const previous = status;
    publish({ kind: "checking" });
    operation = (async () => {
      try {
        const update = await options.check();
        if (disposed) { await close(update); return; }
        await close(pending);
        if (disposed) { await close(update); return; }
        pending = update;
        lastAttemptAt = undefined;
        cache = {
          currentVersion: options.currentVersion,
          checkedAt: now(),
          available: update ? { version: update.version, notes: update.body } : undefined,
        };
        try { options.storage.setItem(UPDATE_CHECK_STORAGE_KEY, JSON.stringify(cache)); } catch { /* Still keep the session cache. */ }
        publish(cache.available ? { kind: "available", ...cache.available } : { kind: "uptodate" });
      } catch (error) {
        if (force) publish({ kind: "error", message: error instanceof Error ? error.message : String(error) });
        else publish(previous); // Background network failures should not interrupt work.
      } finally {
        operation = null;
      }
    })();
    return operation;
  };

  const installUpdate = async () => {
    if (disposed || operation || status.kind !== "available") return;
    // Cached notices survive restarts; acquire a fresh native resource to install.
    if (!pending) await checkForUpdates(true);
    if (disposed || operation || !pending || status.kind !== "available") return;
    const update = pending;
    let received = 0;
    let total = 0;
    publish({ kind: "downloading", progress: 0, total: 0, version: update.version });
    operation = (async () => {
      try {
        await update.downloadAndInstall((event) => {
          if (event.event === "Started") total = event.data.contentLength || 0;
          if (event.event === "Progress") received += event.data.chunkLength;
          publish({ kind: "downloading", progress: received, total, version: update.version });
        });
        publish({ kind: "ready", version: update.version });
        await options.prepareToExit();
        await options.relaunch();
      } catch (error) {
        publish({ kind: "error", message: error instanceof Error ? error.message : String(error) });
      } finally {
        operation = null;
      }
    })();
    await operation;
  };

  options.onState(status);
  return {
    checkForUpdates,
    installUpdate,
    dispose: () => { disposed = true; void close(pending); pending = null; },
  };
}
