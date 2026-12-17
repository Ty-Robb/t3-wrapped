import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import usage from "./usage.js";
const { readUsage, exampleUsage } = usage;

function bucket(day, provider = "codex") {
  return {
    day,
    provider,
    model: "private-model",
    sourcePath: "private-source",
    sessions: 7,
    totals: {
      uncachedInputTokens: 1,
      cachedInputTokens: 2,
      cacheCreationTokens: 3,
      outputTokens: 4,
      reasoningTokens: 2,
    },
  };
}
function snapshot(host = "private-machine") {
  return {
    timeZone: "UTC",
    readAt: "2026-06-05T13:00:00Z",
    sinceDay: "2026-06-01",
    untilDay: "2026-06-05",
    buckets: [bucket("2026-06-02"), bucket("2026-06-04"), bucket("2026-06-05")],
    sources: [
      {
        status: "ok",
        distinctSessions: 7,
        fingerprint: {
          hostId: host,
          provider: "codex",
          resolvedHomePath: "private-path",
          volumeId: "private-disk",
        },
      },
    ],
  };
}

test("counts cache writes once, excludes reasoning already in output and counts distinct sessions", () => {
  const report = readUsage(snapshot());
  assert.equal(report.total, 30);
  assert.equal(report.output, 12);
  assert.equal(report.cached, 6);
  assert.equal(report.sessions, 7);
  assert.deepEqual(
    report.days.map((d) => d.total),
    [0, 10, 0, 10, 10],
  );
  assert.equal(report.active, 3);
  assert.equal(report.streak, 2);
  assert.equal(report.peak.date, "2026-06-02");
  assert.doesNotMatch(JSON.stringify(report), /private-/);
});

test("picks one recent window and prefers the wider one when read times match", () => {
  const old = { ...snapshot(), readAt: "2026-06-05T11:00:00Z", sinceDay: "2026-05-01" };
  const short = { ...snapshot(), sinceDay: "2026-06-05", buckets: [bucket("2026-06-05")] };
  const cache = (...rows) => ({ entries: rows.map((summary) => ({ summary })) });
  assert.equal(readUsage(cache(old, short)).total, 10);
  assert.equal(readUsage(cache(short, snapshot(), old)).total, 30);
});

test("uses local dates across New Year and omits session totals after clipping", () => {
  const s = {
    ...snapshot(),
    sinceDay: "2025-12-30",
    untilDay: "2026-01-04",
    readAt: "2025-12-31T23:30:00Z",
    timeZone: "Europe/Paris",
    buckets: [bucket("2025-12-31"), bucket("2026-01-01")],
  };
  const report = readUsage(s);
  assert.equal(report.first, "2026-01-01");
  assert.equal(report.last, "2026-01-01");
  assert.equal(report.total, 10);
  assert.equal(report.sessions, null);
});

test("combines distinct machines by day, rejecting shared directories and mismatched date ranges", () => {
  const a = snapshot("a"),
    b = snapshot("b");
  const report = readUsage(a, b);
  assert.equal(report.total, 60);
  assert.equal(report.machines, 2);
  assert.equal(report.active, 3);
  assert.equal(report.streak, 2);
  assert.equal(report.sessions, null);
  assert.throws(() => readUsage(a, a), /duplicate/);
  assert.throws(() => readUsage(a, { ...b, timeZone: "Europe/Paris" }), /time zone/);
  assert.throws(() => readUsage(a, { ...b, sinceDay: "2026-05-31" }), /same dates/);
  assert.throws(() => readUsage(a, { ...b, sources: [] }), /identified/);
  for (const s of [a, b]) s.sources[0].fingerprint.physicalSourceId = "same-volume";
  assert.throws(() => readUsage(a, b), /duplicate/);
});

test("separate hours add up but overlapping buckets do not", () => {
  const record = bucket("2026-06-02");
  const hour = { ...record, hourStart: "2026-06-02T12:00:00Z" };
  const s = { ...snapshot(), buckets: [hour, { ...hour, hourStart: "2026-06-02T13:00:00Z" }] };
  assert.equal(readUsage(s).total, 20);
  for (const extra of [record, hour])
    assert.throws(() => readUsage({ ...s, buckets: [hour, extra] }), /Overlapping/);
});

test("unknown labels stay private and all provider shares reconcile", () => {
  const buckets = ["codex", "claude", "grok", "pi", "private-provider"].map((key) =>
    bucket("2026-06-05", key),
  );
  const report = readUsage({ ...snapshot(), buckets });
  assert.deepEqual(report.providers, [
    ["codex", 10],
    ["claude", 10],
    ["grok", 10],
    ["other", 20],
  ]);
  assert.doesNotMatch(JSON.stringify(report), /private-/);
});

test("rejects missing, invalid, filtered or incomplete summaries", () => {
  for (const changed of [
    { buckets: [] },
    { buckets: [{ day: "2026-06-01", totals: { uncachedInputTokens: -1 } }] },
    { sinceDay: "2026-02-30" },
    { modelFilter: { exclude: [{ model: "a" }] } },
    { sources: [{ status: "ok", refreshing: true }] },
    { sources: [{ status: "partial" }] },
    { sources: [{ status: "failed" }] },
    { accessRequests: [{}] },
  ])
    assert.throws(() => readUsage({ ...snapshot(), ...changed }));
  assert.throws(() => readUsage({ entries: [] }), /No matching/);
});

test("the portable report has only sanitized aggregates and reruns use separate folders", (t) => {
  const dir = mkdtempSync(join(tmpdir(), "wrapped-test-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const path = join(dir, "data.json");
  writeFileSync(path, JSON.stringify(snapshot()));
  const run = (...args) =>
    execFileSync(
      process.execPath,
      [fileURLToPath(new URL("./make.mjs", import.meta.url)), "--html-only", "--out", dir, ...args],
      { env: { ...process.env, T3CODE_HOME: dir } },
    );
  run("--input", path);
  run("--input", path);
  const reports = readdirSync(dir).filter((x) => x.startsWith("Wrapped-"));
  assert.equal(reports.length, 2);
  const html = readFileSync(join(dir, reports[0], "personal.html"), "utf8");
  assert.doesNotMatch(html, /private-|<script src=/);
  assert.match(html, /connect-src 'none'/);
  assert.match(html, /"total":30/);
  run("--demo");
  const demo = readdirSync(dir).find((x) => x.startsWith("Sample-"));
  assert.match(readFileSync(join(dir, demo, "sample.html"), "utf8"), /"example":true/);
  assert.equal(exampleUsage().active, 59);
});
