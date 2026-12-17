// The CLI and the offline page use the same reader. Only totals, dates and public provider names reach a card.
function readUsage(...documents) {
  const year = 2026;
  const date = (value) => {
    if (
      typeof value !== "string" ||
      !/^\d{4}-\d\d-\d\d$/.test(value) ||
      !Number.isFinite(Date.parse(value)) ||
      new Date(value).toISOString().slice(0, 10) !== value
    )
      throw new Error("The usage summary has an invalid date. Refresh Usage and try again.");
    return value;
  };
  const count = (n) => {
    if (!Number.isSafeInteger(n) || n < 0)
      throw new Error("The summary has a missing or invalid token count.");
    return n;
  };
  const hosts = new Set(),
    paths = new Set(),
    physical = new Set();
  function snapshot(document) {
    const entries = Array.isArray(document?.entries)
      ? document.entries.map((e) => e?.summary)
      : [document];
    // A 7-day and a 90-day summary usually overlap. Use the latest snapshot. Prefer the longer one on a tie.
    const matches = entries.filter(
      (s) =>
        s &&
        Array.isArray(s.buckets) &&
        Number.isFinite(Date.parse(s.readAt)) &&
        date(s.untilDay) >= year + "-01-01" &&
        date(s.sinceDay) <= year + "-12-31",
    );
    const s = matches.sort(
      (a, b) =>
        Date.parse(b.readAt) - Date.parse(a.readAt) ||
        Date.parse(b.untilDay) -
          Date.parse(b.sinceDay) -
          (Date.parse(a.untilDay) - Date.parse(a.sinceDay)),
    )[0];
    if (!s)
      throw new Error(
        "No matching " +
          year +
          " summary. Open Usage in T3 Code, choose a date range and let it finish loading.",
      );
    if (s.modelFilter?.include || s.modelFilter?.exclude?.length)
      throw new Error("Clear model filters in Usage and refresh before exporting.");
    if (s.sources != null && !Array.isArray(s.sources))
      throw new Error("This file does not contain a valid usage summary.");
    if (
      s.accessRequests?.length ||
      s.status === "provisional" ||
      s.sources?.some((src) => src?.refreshing || !["ok", "missing"].includes(src?.status))
    )
      throw new Error(
        "The scan is incomplete. Wait for Usage to finish or refresh the affected provider.",
      );
    if (s.sinceDay > s.untilDay) throw new Error("The usage dates are reversed.");
    let today;
    try {
      today = new Intl.DateTimeFormat("sv-SE", {
        timeZone: s.timeZone || "UTC",
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
      }).format(new Date(s.readAt));
    } catch {
      throw new Error("Invalid time zone in summary.");
    }
    const first = s.sinceDay < year + "-01-01" ? year + "-01-01" : s.sinceDay;
    const last = [s.untilDay, year + "-12-31", date(today)].sort()[0];
    const sources = (s.sources ?? []).filter((src) => src.status === "ok");
    const hostIds = new Set();
    for (const src of sources) {
      const f = src.fingerprint;
      if (documents.length > 1 && (!f?.hostId || !f.provider || !f.resolvedHomePath))
        throw new Error("Each machine needs its own identifiable T3 usage sources.");
      if (!f) continue;
      if (f.hostId) hostIds.add(f.hostId);
      const key = JSON.stringify([f.hostId, f.provider, f.resolvedHomePath, f.volumeId]);
      const id = f.physicalSourceId && JSON.stringify([f.provider, f.physicalSourceId]);
      if (paths.has(key) || (id && physical.has(id)))
        throw new Error(
          "Two sources point to the same directory. Choose a summary without duplicate sources.",
        );
      paths.add(key);
      if (id) physical.add(id);
    }
    if (hostIds.size > 1) throw new Error("Choose a separate summary from each machine.");
    if (documents.length > 1) {
      const [host] = hostIds;
      if (!host || hosts.has(host) || !s.timeZone)
        throw new Error("Use one identified summary per machine with an explicit time zone.");
      hosts.add(host);
    }
    // Distinct sessions cannot be summed across daily buckets or clipped to a different year.
    let sessions = null;
    if (
      documents.length === 1 &&
      first === s.sinceDay &&
      last === s.untilDay &&
      sources.length &&
      sources.every(
        (src) => Number.isSafeInteger(src.distinctSessions) && src.distinctSessions >= 0,
      )
    ) {
      const n = sources.reduce((a, src) => a + src.distinctSessions, 0);
      if (n > 0) sessions = count(n);
    }
    return { first, last, sessions, s };
  }
  if (!documents.length) throw new Error("Choose a usage summary.");
  const snapshots = documents.map(snapshot);
  const { first, last, sessions, s: reference } = snapshots[0];
  if (
    snapshots.some(
      (row) => row.first !== first || row.last !== last || row.s.timeZone !== reference.timeZone,
    )
  ) {
    throw new Error("Choose the same dates and time zone on every machine.");
  }
  const days = [];
  for (let ts = Date.parse(first); ts <= Date.parse(last); ts += 86400000)
    days.push({ date: new Date(ts).toISOString().slice(0, 10), total: 0 });
  const calendar = new Map(days.map((d) => [d.date, d]));
  const names = new Set([
    "codex",
    "antigravity",
    "claude",
    "grok",
    "cursor",
    "opencode",
    "muse",
    "pi",
  ]);
  const totals = new Map();
  let total = 0,
    cached = 0,
    output = 0;
  for (const { s } of snapshots) {
    const before = total;
    const cells = new Set(),
      units = new Set();
    for (const b of s.buckets) {
      const when = date(b?.day);
      if (when < s.sinceDay || when > s.untilDay)
        throw new Error("A usage record is outside the summary dates.");
      const row = calendar.get(when);
      if (!row) continue;
      units.add(b.hourStart ? "hour" : "day");
      const cell = JSON.stringify([
        when,
        b.hourStart ?? null,
        b.provider,
        b.sourcePath ?? null,
        b.model ?? null,
      ]);
      if (cells.has(cell) || units.size !== 1)
        throw new Error("Overlapping usage records found. Use one unmodified summary.");
      cells.add(cell);
      const t = b.totals;
      const value =
        count(t?.uncachedInputTokens) +
        count(t?.cachedInputTokens) +
        count(t?.cacheCreationTokens) +
        count(t?.outputTokens);
      if (!value) continue;
      const key = names.has(b.provider) ? b.provider : "other";
      row[key] = (row[key] || 0) + value;
      row.total += value;
      totals.set(key, (totals.get(key) || 0) + value);
      total = count(total + value);
      cached += t.cachedInputTokens;
      output += t.outputTokens;
    }
    if (total === before)
      throw new Error("No recorded tokens in this window. Try a longer range in Usage.");
  }
  const providers = [...totals].sort((a, b) => b[1] - a[1]);
  if (providers.length > 4 || providers.some(([k]) => k === "other")) {
    const top = providers.filter(([k]) => k !== "other").slice(0, 3);
    const rest = total - top.reduce((n, [, v]) => n + v, 0);
    providers.splice(0, providers.length, ...top, ["other", rest]);
  }
  let active = 0,
    streak = 0,
    run = 0,
    peak = days[0];
  for (const day of days) {
    if (day.total) {
      active++;
      run++;
    } else run = 0;
    streak = Math.max(streak, run);
    if (day.total > peak.total) peak = day;
  }
  return {
    year,
    first,
    last,
    days,
    active,
    streak,
    peak,
    total,
    cached,
    output,
    providers,
    sessions,
    machines: documents.length,
  };
}

// Independent, deterministic examples. The demo never reads a T3 file.
function exampleUsage() {
  const entries = Array.from({ length: 64 }, (_, i) => {
    const day = new Date(Date.UTC(2026, 3, 6 + i)).toISOString().slice(0, 10);
    return ["codex", "claude", "opencode", "pi"].map((provider, p) => {
      const weight = [46, 28, 18, 8][p];
      const amount = [6, 17, 24, 30, 58].includes(i)
        ? 0
        : Math.round(
            (1 + Math.cos(i * 0.56 + p * 1.75) * 0.76) *
              (i === 43 ? 4 : 1) *
              (1 + (i % 4) / 3) *
              weight *
              24500,
          );
      return {
        day,
        provider,
        totals: {
          uncachedInputTokens: Math.floor(amount * 0.18),
          cachedInputTokens: Math.floor(amount * 0.7),
          cacheCreationTokens: Math.floor(amount * 0.03),
          outputTokens: Math.floor(amount * 0.09),
        },
      };
    });
  });
  const data = readUsage({
    sinceDay: "2026-04-06",
    untilDay: "2026-06-08",
    readAt: "2026-06-08T21:00:00Z",
    timeZone: "UTC",
    buckets: entries.flat(),
    sources: [{ status: "ok", distinctSessions: 732 }],
  });
  return { ...data, example: true };
}
if (typeof module !== "undefined") module.exports = { readUsage, exampleUsage };
