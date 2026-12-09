import assert from "node:assert/strict";
import test from "node:test";
import { createAppUpdater, UPDATE_CHECK_STORAGE_KEY } from "../src/lib/appUpdater.ts";

const localTime = (day, hour = 10) => new Date(2026, 11, day, hour).getTime();

function fixture(overrides = {}) {
  let time = localTime(9);
  const values = new Map();
  const states = [];
  const calls = [];
  const candidate = {
    version: "2.9.0",
    body: "Melhorias",
    close: async () => { calls.push("close"); },
    downloadAndInstall: async (callback) => {
      calls.push("download");
      callback({ event: "Started", data: { contentLength: 100 } });
      callback({ event: "Progress", data: { chunkLength: 50 } });
      callback({ event: "Finished" });
    },
  };
  const storage = { getItem: (key) => values.get(key) ?? null, setItem: (key, value) => values.set(key, value) };
  const options = {
    currentVersion: "2.8.2", storage,
    check: async () => { calls.push("check"); return candidate; },
    prepareToExit: async () => { calls.push("save"); },
    relaunch: async () => { calls.push("relaunch"); },
    onState: (state) => states.push(state),
    now: () => time,
    ...overrides,
  };
  const updater = createAppUpdater(options);
  return { updater, options, candidate, states, calls, values, setTime: (next) => { time = next; } };
}

test("daily checks survive restart and check again on the next local date", async () => {
  const f = fixture();
  await f.updater.checkForUpdates();
  assert.deepEqual(f.calls, ["check"]); // Detection never downloads automatically.
  assert.equal(f.states.at(-1).kind, "available");
  await f.updater.checkForUpdates();
  const restarted = createAppUpdater(f.options);
  assert.equal(f.states.at(-1).version, "2.9.0"); // Cached notice survives restart.
  await restarted.checkForUpdates();
  assert.deepEqual(f.calls, ["check"]);
  f.setTime(localTime(10, 0));
  await restarted.checkForUpdates();
  assert.deepEqual(f.calls, ["check", "check"]);
  f.updater.dispose();
  restarted.dispose();
});

test("manual checks bypass the daily cache, including when no update is available", async () => {
  let checks = 0;
  const f = fixture({ check: async () => { checks++; return null; } });
  await f.updater.checkForUpdates();
  await f.updater.checkForUpdates();
  assert.equal(checks, 1);
  assert.equal(f.states.at(-1).kind, "uptodate");
  await f.updater.checkForUpdates(true);
  assert.equal(checks, 2);
});

test("a successful check just before midnight does not delay the next day's check", async () => {
  let checks = 0;
  const f = fixture({ check: async () => { checks++; return null; } });
  f.setTime(localTime(9, 23) + 59 * 60_000);
  await f.updater.checkForUpdates();
  f.setTime(localTime(10, 0) + 60_000);
  await f.updater.checkForUpdates();
  assert.equal(checks, 2);
});

test("network failures stay quiet and retry after backoff without consuming the day", async () => {
  let checks = 0;
  const f = fixture({ check: async () => { checks++; throw new Error("offline"); } });
  await f.updater.checkForUpdates();
  assert.equal(f.states.at(-1).kind, "idle");
  assert.equal(f.values.get(UPDATE_CHECK_STORAGE_KEY), undefined);
  await f.updater.checkForUpdates();
  assert.equal(checks, 1);
  f.setTime(localTime(9, 11));
  await f.updater.checkForUpdates();
  assert.equal(checks, 2);
  await f.updater.checkForUpdates(true);
  assert.deepEqual(f.states.at(-1), { kind: "error", message: "offline" });
});

test("focus and timer checks share a single in-flight request; disposed responses are released", async () => {
  let resolve;
  let checks = 0;
  const f = fixture({ check: () => { checks++; return new Promise((done) => { resolve = done; }); } });
  const first = f.updater.checkForUpdates();
  const second = f.updater.checkForUpdates(true);
  assert.equal(first, second);
  assert.equal(checks, 1);
  f.updater.dispose();
  resolve(f.candidate);
  await first;
  assert.deepEqual(f.calls, ["close"]);
  assert.equal(f.values.get(UPDATE_CHECK_STORAGE_KEY), undefined);
});

test("an explicitly requested install refreshes cached metadata, downloads, saves, then restarts", async () => {
  const f = fixture();
  await f.updater.checkForUpdates();
  f.updater.dispose();
  f.calls.length = 0;
  const restarted = createAppUpdater(f.options);
  await restarted.installUpdate();
  assert.deepEqual(f.calls, ["check", "download", "save", "relaunch"]);
  assert(f.states.some((state) => state.kind === "downloading" && state.progress === 50 && state.total === 100));
  assert.equal(f.states.at(-1).kind, "ready");
  restarted.dispose();
});

test("upgrading the installed app invalidates the previous version's cached notice", async () => {
  const f = fixture();
  await f.updater.checkForUpdates();
  const restarted = createAppUpdater({ ...f.options, currentVersion: "2.9.0", check: async () => null });
  assert.equal(f.states.at(-1).kind, "idle");
  await restarted.checkForUpdates();
  assert.equal(f.states.at(-1).kind, "uptodate");
  assert.equal(JSON.parse(f.values.get(UPDATE_CHECK_STORAGE_KEY)).available, undefined);
  f.updater.dispose();
});

test("broken storage and future timestamps do not prevent update detection", async () => {
  const f = fixture({ storage: { getItem: () => { throw new Error("unavailable"); }, setItem: () => { throw new Error("full"); } } });
  await f.updater.checkForUpdates();
  assert.equal(f.states.at(-1).kind, "available");
  f.updater.dispose();
  const g = fixture();
  g.values.set(UPDATE_CHECK_STORAGE_KEY, JSON.stringify({ currentVersion: "2.8.2", checkedAt: localTime(11), available: { version: "2.9.0" } }));
  const restarted = createAppUpdater(g.options);
  await restarted.checkForUpdates();
  assert.deepEqual(g.calls, ["check"]);
  restarted.dispose();
});
