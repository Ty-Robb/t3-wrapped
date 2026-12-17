const styles = {
  press: { name: "Newspaper", accent: "#c7533c" },
  streak: { name: "Streak", accent: "#c5e936" },
  terminal: { name: "Terminal", accent: "#40cc80" },
  mix: { name: "Provider mix", accent: "#f580bc" },
  chart: { name: "Daily chart", accent: "#9376ef" },
};
if (typeof module !== "undefined") module.exports = { styles };

function renderCard(style, d, S = 2) {
  const W = 1200,
    H = 1440,
    c = document.createElement("canvas");
  c.width = W * S;
  c.height = H * S;
  const g = c.getContext("2d", { alpha: false });
  g.scale(S, S);
  const sans = 'Inter, "Helvetica Neue", Arial, sans-serif',
    mono = "Menlo, Consolas, monospace",
    display = '"Times New Roman",Times,serif';
  const { floor, round, max, min, cos, sin, PI } = Math;
  const box = (x, y, w, h, col) => {
    g.fillStyle = col;
    g.fillRect(x, y, w, h);
  };
  const line = (x, y, x2, y2, col, w = 1, dash = []) => {
    g.save();
    g.setLineDash(dash);
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(x2, y2);
    g.strokeStyle = col;
    g.lineWidth = w;
    g.stroke();
    g.restore();
  };
  const disk = (x, y, r, col) => {
    g.beginPath();
    g.arc(x, y, r, 0, 2 * PI);
    g.fillStyle = col;
    g.fill();
  };
  const poly = (pts, col) => {
    g.fillStyle = col;
    g.beginPath();
    pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
    g.closePath();
    g.fill();
  };
  const word = (
    s,
    x,
    y,
    size,
    col,
    weight = 500,
    ls = -0.03,
    align = "left",
    font = sans,
    cap = 1200,
    italic = false,
  ) => {
    g.save();
    g.font = (italic ? "italic " : "") + weight + " " + size + "px " + font;
    g.fillStyle = col;
    g.letterSpacing = ls * size + "px";
    g.textAlign = align;
    g.textBaseline = "alphabetic";
    const m = g.measureText(s),
      scale = min(1, cap / m.width);
    g.translate(x, y);
    g.scale(scale, 1);
    g.fillText(s, 0, 0);
    const bounds = [
      -m.actualBoundingBoxLeft * scale,
      -m.actualBoundingBoxAscent,
      m.actualBoundingBoxRight * scale,
      m.actualBoundingBoxDescent,
    ];
    let mat = g.getTransform();
    for (const ax of [bounds[0], bounds[2]])
      for (const ay of [bounds[1], bounds[3]]) {
        const q = mat.transformPoint({ x: ax, y: ay });
        if (q.x < 0 || q.x > c.width || q.y < 0 || q.y > c.height)
          throw Error(style + " out of bounds " + s + " " + q.x / S + "," + q.y / S);
      }
    g.restore();
    return m.width * scale;
  };
  const grain = (amplitude) => {
    const pixels = g.getImageData(0, 0, c.width, c.height),
      a = pixels.data;
    let seed = 143;
    const rand = () => {
      seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
      return seed / 4294967296;
    };
    for (let y = 0; y < c.height; y += 2)
      for (let x = 0; x < c.width; x += 2) {
        const val = round((rand() + rand() - 1) * amplitude),
          i = (y * c.width + x) * 4;
        for (let j of [i, i + 4, i + 4 * c.width, i + 4 * c.width + 4]) {
          a[j] += val;
          a[j + 1] += val;
          a[j + 2] += val;
        }
      }
    g.putImageData(pixels, 0, 0);
  };
  const num = (n, k = 2) => {
    for (const [div, u] of [
      [1e12, "T"],
      [1e9, "B"],
      [1e6, "M"],
      [1e3, "K"],
    ])
      if (n >= div) return (n / div).toFixed(k) + u;
    return Number(n.toFixed(2)).toLocaleString("en-GB");
  };
  const count = (n) => n.toLocaleString("en-GB");
  const day = (s, full = false) =>
    new Date(s + "T12:00Z").toLocaleDateString("en-GB", {
      day: "numeric",
      month: full ? "long" : "short",
      timeZone: "UTC",
    });
  const span =
    (d.first === d.last ? "" : day(d.first) + " – ") + day(d.last) + " " + d.last.slice(0, 4);
  const scope = d.example
    ? "Sample data"
    : d.machines === 1
      ? "1 machine"
      : d.machines + " machines";
  const year = d.last.slice(0, 4),
    tot = num(d.total),
    rate =
      d.total === d.output ? "N/A" : ((100 * d.cached) / (d.total - d.output)).toFixed(1) + "%";
  const prov = (k) =>
    ({
      claude: "Claude Code",
      antigravity: "Antigravity",
      codex: "Codex",
      grok: "Grok",
      pi: "Pi",
      muse: "Muse Code",
      cursor: "Cursor",
      opencode: "OpenCode",
    })[k] || "Other";
  const pct = (v) => ((100 * v) / d.total).toFixed(1) + "%";
  const providers = d.providers;
  const days = d.days;
  const series = days.map((v) => v.total);
  const peak = d.peak;
  const active = d.active;
  const output = num(d.output, 1);
  const topProvider = prov(providers.reduce((a, b) => (a[1] >= b[1] ? a : b))[0]);
  const timeLabel = d.streak === 1 ? "1 day" : d.streak + " days";
  const sessionText =
    d.sessions == null
      ? ""
      : " in " + count(d.sessions) + (d.sessions === 1 ? " session" : " sessions");
  const tickCount = Math.min(days.length, 5);
  const ticks = Array.from({ length: tickCount }, (_, i) =>
    round(((days.length - 1) * i) / max(1, tickCount - 1)),
  );
  let run = 0,
    start = 0,
    stop = -1;
  days.forEach((v, i) => {
    run = v.total > 0 ? run + 1 : 0;
    if (run > stop - start + 1) {
      stop = i;
      start = i - run + 1;
    }
  });
  if (stop - start + 1 !== d.streak) throw Error("Streak check");
  if (
    series.reduce((a, b) => a + b, 0) !== d.total ||
    providers.reduce((a, b) => a + b[1], 0) !== d.total
  )
    throw Error("Total check");
  const issue = (s, x, y, sz, col, align = "left", weight = 550, cap = 1160) =>
    word(s, x, y, sz, col, weight, 0.015, align, mono, cap);
  if (style === "press") {
    const paper = "#f5efdf",
      ink = "#1e211f",
      red = "#b23123",
      sub = "#544d44",
      l = 60,
      r = 1140;
    box(0, 0, W, H, paper);
    const type = (s, x, y, z, w = 400, col = ink, cap = 1080, align = "left", i = false) =>
      word(s, x, y, z, col, w, -0.043, align, display, cap, i);
    const rule = (y, w = 1.6) => line(l, y, r, y, ink, w);
    rule(54, 4);
    rule(62, 1.3);
    issue("PERSONAL EDITION", l, 106, 25, ink);
    issue(span.toUpperCase(), 600, 106, 25, ink, "center");
    issue(scope.toUpperCase(), r, 106, 25, ink, "right");
    rule(132, 1.4);
    type("Usage", l - 4, 230, 102, 750, ink, 480);
    type("Wrapped", r - 5, 230, 100, 400, red, 580, "right", true);
    rule(260, 6);
    rule(270, 1);
    const factor = { B: "billion", T: "trillion", M: "million", K: "thousand" }[tot.at(-1)];
    const headline = factor ? tot.slice(0, -1) + " " + factor : tot;
    type(
      headline + (d.total === 1 ? " token" : " tokens"),
      595,
      413,
      140,
      400,
      ink,
      1094,
      "center",
    );
    type(
      "Recorded over " +
        active +
        (active === 1 ? " active day" : " active days") +
        sessionText +
        ".",
      600,
      481,
      46,
      400,
      sub,
      1070,
      "center",
      true,
    );
    rule(525);
    issue("CUMULATIVE TOKENS", l, 582, 25, red, "left", 700);
    const graph = { x: 140, y: 646, w: 983, h: 290 };
    const top = graph.y,
      bot = top + graph.h;
    let n = 0;
    const x = (i) =>
      days.length === 1 ? graph.x + graph.w / 2 : graph.x + (i * graph.w) / (days.length - 1);
    const y = (v) => bot - (graph.h * v) / d.total;
    const pts = series.map((v, i) => [x(i), y((n += v))]);
    const major = 10 ** floor(Math.log10(d.total * 0.95));
    const threshold = max(1, floor((0.95 * d.total) / major) * major);
    let t = 0;
    const hit = series.findIndex((v) => (t += v) >= threshold);
    if (hit >= 0 && threshold > 0)
      type(
        num(threshold, 0) + " reached on " + day(days[hit].date, true),
        r,
        582,
        37,
        400,
        ink,
        650,
        "right",
        true,
      );
    const tick = max(1, floor(threshold / 4));
    for (let i = 0; i < 5 && i * tick <= threshold; i++) {
      let v = i * tick,
        yy = y(v);
      line(graph.x, yy, r, yy, i ? "#b4aa98" : ink, i ? 1.2 : 1.7, i ? [5, 6] : []);
      issue(
        v
          ? num(v, v >= 1000 ? 2 : 0).replace(/\.?0+([KMBT])$/, (a, u) =>
              a.startsWith(".") ? u : a,
            )
          : "0",
        117,
        yy + 8,
        22,
        sub,
        "right",
        450,
        67,
      );
    }
    const fillPath = new Path2D();
    fillPath.moveTo(graph.x, bot);
    for (let p of pts) fillPath.lineTo(...p);
    fillPath.lineTo(x(series.length - 1), bot);
    fillPath.closePath();
    g.save();
    g.clip(fillPath);
    box(graph.x, top, graph.w, graph.h, "#eed1bd");
    for (let i = 0; i < graph.w + graph.h; i += 7)
      line(graph.x + i, bot, graph.x + i - graph.h, top, "#cc7864", 1.3);
    g.restore();
    g.beginPath();
    g.lineWidth = 5;
    g.lineJoin = "round";
    g.strokeStyle = red;
    pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
    g.stroke();
    const call = (i) => {
      let [a, b] = pts[i];
      disk(a, b, 10, paper);
      disk(a, b, 6, red);
    };
    call(pts.length - 1);
    if (hit > 0 && hit < days.length - 2) {
      line(x(hit), pts[hit][1], x(hit), bot, ink, 1.4, [6, 5]);
      call(hit);
    }
    for (const k of ticks) {
      issue(
        day(days[k].date).toUpperCase(),
        x(k),
        981,
        23,
        ink,
        days.length === 1
          ? "center"
          : k === 0
            ? "left"
            : k === days.length - 1
              ? "right"
              : "center",
        450,
      );
    }
    rule(1023, 2.2);
    line(661, 1051, 661, 1307, ink, 1.5);
    issue("PROVIDER", l, 1076, 22, sub);
    issue("SHARE OF TOKENS", 616, 1076, 22, sub, "right");
    line(l, 1095, 616, 1095, "#928878", 1);
    providers.forEach(([p, v], i) => {
      let yy = 1141 + 53 * i;
      type(prov(p), l, yy, 41, 400);
      type(pct(v), 616, yy, 41, 700, ink, 184, "right");
    });
    issue("LONGEST STREAK", 710, 1076, 22, sub);
    type(timeLabel, 704, 1192, 108, 400, red, 423, "left", true);
    type(
      day(days[start].date, true) + " to " + day(days[stop].date, true),
      710,
      1252,
      35,
      400,
      ink,
      423,
    );
    type("Peak of " + num(peak.total) + " on " + day(peak.date), 710, 1300, 34, 400, ink, 425);
    rule(1335, 2);
    issue(num(d.cached) + " CACHED INPUT", l, 1383, 23, ink);
    issue(rate + " CACHE HIT", 600, 1383, 23, ink, "center");
    issue(output + " OUTPUT", r, 1383, 23, ink, "right");
    grain(3.5);
  }
  if (style === "streak") {
    const blue = "#1424d5",
      navy = "#081451",
      lime = "#dcff37",
      white = "#fffefa",
      pale = "#bac9ff",
      left = 60,
      right = W - left;
    box(0, 0, W, H, blue);
    word("Usage Wrapped", left, 100, 57, white, 730, -0.066);
    const slash = (x, y, w, h, col) =>
      poly(
        [
          [x, y],
          [x + w, y],
          [x + w - h * 0.32, y + h],
          [x - h * 0.32, y + h],
        ],
        col,
      );
    for (let i = 0; i < 8; i++) slash(807 + i * 20, 56, 11, 45, white);
    word(year, right, 100, 60, lime, 870, -0.066, "right", sans, 155);
    line(left, 142, right, 142, white, 2.5);
    const small = (s, x, y, col = white, align = "left", sz = 28, cap = 1080) =>
      word(s, x, y, sz, col, 740, 0.012, align, sans, cap);
    small("LONGEST STREAK", left, 209, lime);
    small(
      (day(days[start].date) + " – " + day(days[stop].date)).toUpperCase(),
      right,
      209,
      white,
      "right",
    );
    const block = (s, x, y, w, h, color, shear = -0.16) => {
      g.save();
      g.font = "900 520px " + sans;
      g.letterSpacing = "-24px";
      g.textAlign = "left";
      g.textBaseline = "alphabetic";
      const m = g.measureText(s);
      const scX = w / (m.actualBoundingBoxLeft + m.actualBoundingBoxRight),
        scY = h / (m.actualBoundingBoxAscent + m.actualBoundingBoxDescent);
      g.translate(x, y + h);
      g.transform(1, 0, shear, 1, 0, 0);
      g.scale(scX, scY);
      g.fillStyle = color;
      g.fillText(s, m.actualBoundingBoxLeft, -m.actualBoundingBoxDescent);
      g.restore();
    };
    block(String(d.streak), 36, 252, 592, 464, lime, -0.18);
    block(d.streak === 1 ? "DAY" : "DAYS", 742, 266, 376, 155, white, -0.155);
    block("IN A", 720, 439, 250, 96, white, -0.155);
    block("ROW", 690, 557, 370, 155, white, -0.155);
    for (let j = 0; j < 3; j++) slash(1023 + j * 33, 438, 21, 98, lime);
    const gap = 3,
      step = (right - left - 20) / days.length;
    for (let i = 0; i < days.length; i++) {
      const col = i >= start && i <= stop ? lime : days[i].total ? white : "#5667e4";
      slash(left + 22 + step * i, 779, step - min(gap, step * 0.24), 68, col);
    }
    issue(day(d.first).toUpperCase(), left, 894, 26, white);
    issue(day(d.last).toUpperCase(), right, 894, 26, white, "right");
    issue(
      active + (active === 1 ? " ACTIVE DAY OUT OF " : " ACTIVE DAYS OUT OF ") + days.length,
      600,
      894,
      26,
      lime,
      "center",
      700,
    );
    poly(
      [
        [0, 968],
        [1200, 923],
        [1200, H],
        [0, H],
      ],
      lime,
    );
    const dark = navy;
    small("TOKENS PROCESSED", left, 1047, dark, "left", 29);
    small(d.sessions == null ? "PEAK TOKENS" : "SESSIONS", right, 1047, dark, "right", 29);
    block(tot, left - 6, 1084, 574, 110, dark, -0.14);
    block(
      d.sessions == null ? num(peak.total) : count(d.sessions),
      761,
      1084,
      367,
      110,
      dark,
      -0.14,
    );
    line(left, 1241, right, 1241, navy, 2.5);
    word(
      num(d.cached) + " cached input   /   " + rate + " cache hit   /   " + output + " output",
      left,
      1307,
      34,
      navy,
      625,
      -0.035,
      "left",
      sans,
      1080,
    );
    issue(
      span.toUpperCase() + "    /    " + scope.toUpperCase(),
      left,
      1380,
      26,
      navy,
      "left",
      600,
    );
    for (let j = 0; j < 14; j++) slash(826 + j * 23, 1346, 14, 37, navy);
    grain(2.1);
  }
  if (style === "terminal") {
    const bg = "#06130f",
      green = "#72ffac",
      mint = "#c7ffda",
      amber = "#ffbf6b",
      dim = "#8bb9a0",
      border = "#3d7456";
    box(0, 0, W, H, bg);
    const glow = g.createRadialGradient(W * 0.5, H * 0.39, 5, W * 0.5, H * 0.39, 890);
    glow.addColorStop(0, "#123023");
    glow.addColorStop(1, "#040f0e");
    box(0, 0, W, H, glow);
    const x = 63,
      r = W - x;
    const te = (s, a, y, z = 29, col = mint, align = "left", bold = 500, cap = 1080) =>
      issue(s, a, y, z, col, align, bold, cap);
    const rul = (y) => line(x, y, r, y, border, 1.8, [11, 8]);
    te(">_", x, 96, 52, green, "left", 700);
    te("USAGE WRAPPED", 146, 96, 48, mint, "left", 700);
    te("[" + year + "]", r, 96, 46, green, "right", 700);
    rul(139);
    te(span.toUpperCase(), x, 202, 30, dim);
    te(scope.toUpperCase(), r, 202, 30, dim, "right");
    te("TOKENS PROCESSED", x, 287, 29, green, "left", 600);
    const pixels = {
      0: ["01110", "10001", "10011", "10101", "11001", "10001", "01110"],
      1: ["00100", "01100", "10100", "00100", "00100", "00100", "11111"],
      2: ["11110", "00001", "00001", "01110", "10000", "10000", "11111"],
      3: ["11110", "00001", "00001", "01110", "00001", "00001", "11110"],
      4: ["00010", "00110", "01010", "10010", "11111", "00010", "00010"],
      5: ["11111", "10000", "10000", "11110", "00001", "00001", "11110"],
      6: ["01110", "10000", "10000", "11110", "10001", "10001", "01110"],
      7: ["11111", "00001", "00010", "00100", "01000", "01000", "01000"],
      8: ["01110", "10001", "10001", "01110", "10001", "10001", "01110"],
      9: ["01110", "10001", "10001", "01111", "00001", "00001", "01110"],
      ".": ["00", "00", "00", "00", "00", "11", "11"],
      B: ["11110", "10001", "10001", "11110", "10001", "10001", "11110"],
      K: ["10001", "10010", "10100", "11000", "10100", "10010", "10001"],
      M: ["10001", "11011", "10101", "10101", "10001", "10001", "10001"],
      T: ["11111", "00100", "00100", "00100", "00100", "00100", "00100"],
    };
    const symbols = [...tot.replaceAll(",", "")].map((a) => pixels[a]);
    const dx = (r - x) / (symbols.reduce((a, v) => a + v[0].length + 1, 0) - 1);
    let at = x;
    g.save();
    g.shadowColor = "#3dff8770";
    g.shadowBlur = 17 * S;
    symbols.forEach((rows, k) => {
      rows.forEach((row, j) =>
        [...row].forEach((v, i) => {
          if (v === "1")
            box(
              at + i * dx + 1.5,
              323 + j * 31 + 1.5,
              dx - 3,
              27.8,
              k === symbols.length - 1 ? amber : green,
            );
        }),
      );
      at += (rows[0].length + 1) * dx;
    });
    g.restore();
    te(num(d.cached) + " CACHED INPUT", x, 604, 26, mint, "left", 500, 423);
    te(rate + " CACHE HIT", 625, 604, 26, mint, "center", 500, 255);
    te(output + " OUTPUT", r, 604, 28, mint, "right");
    rul(650);
    te("DAILY TOKENS", x, 715, 31, green, "left", 650);
    te(
      "PEAK  " + num(peak.total) + "  /  " + day(peak.date).toUpperCase(),
      r,
      715,
      30,
      amber,
      "right",
      650,
    );
    const base = 1017,
      rows = 22,
      dy = 11.9,
      bw = (r - x) / series.length;
    for (let i = 0; i < series.length; i++) {
      const levels = (series[i] / peak.total) * rows;
      for (let j = 0; j < rows; j++) {
        const a = x + i * bw,
          y = base - (j + 1) * dy;
        const ww = bw - min(4.4, bw * 0.22);
        box(a, y, ww, dy - 2.3, "#1a382b");
        const f = min(1, max(0, levels - j));
        if (f > 0)
          box(
            a,
            y + (dy - 2.3) * (1 - f),
            ww,
            (dy - 2.3) * f,
            series[i] === peak.total ? amber : j > 9 ? mint : green,
          );
      }
    }
    for (const k of ticks) {
      te(
        day(days[k].date).toUpperCase(),
        days.length === 1 ? 600 : k === 0 ? x : k === days.length - 1 ? r : x + (k + 0.5) * bw,
        1066,
        24,
        dim,
        days.length === 1
          ? "center"
          : k === days.length - 1
            ? "right"
            : k === 0
              ? "left"
              : "center",
      );
    }
    rul(1110);
    const items = [
      d.sessions == null
        ? [
            "PROVIDERS",
            String(providers.length) + (providers.some(([k]) => k === "other") ? "+" : ""),
          ]
        : ["SESSIONS", count(d.sessions)],
      ["ACTIVE DAYS", String(active)],
      ["STREAK", timeLabel.toUpperCase()],
    ];
    items.forEach(([s, v], i) => {
      const a = [x, 444, 824][i];
      te(s, a, 1178, 29, dim);
      te(v, a, 1268, 65, mint, "left", 650, 312);
    });
    rul(1318);
    te("> LARGEST SHARE", x, 1385, 30, green, "left", 600);
    te(topProvider.toUpperCase(), r - 42, 1385, 34, amber, "right", 700, 575);
    box(r - 24, 1351, 23, 39, green);
    for (let yy = 0; yy < H; yy += 4) box(0, yy, W, 0.75, "rgba(0,0,0,.18)");
  }
  if (style === "mix") {
    const paper = "#f9dbee",
      ink = "#201124",
      red = "#ff5220",
      purple = "#6334cf",
      pink = "#f4368c",
      colors = [red, purple, pink, ink];
    const l = 58,
      r = 1142;
    box(0, 0, W, H, paper);
    word("Usage Wrapped", l, 101, 58, ink, 660, -0.064);
    word(year, r, 101, 60, ink, 720, -0.068, "right");
    line(l, 145, r, 145, ink, 3.5);
    word("Provider mix", l - 7, 333, 181, ink, 745, -0.058, "left", sans, 1089);
    const cx = 393,
      cy = 759,
      rad = 338,
      hole = 178;
    let rot = -PI / 2;
    const arc = (a, b, fill) => {
      g.beginPath();
      g.arc(cx, cy, rad, a, b);
      g.arc(cx, cy, hole, b, a, true);
      g.closePath();
      g.fillStyle = fill;
      g.fill();
    };
    for (let i = 0; i < providers.length; i++) {
      const [, v] = providers[i],
        next = rot + (v / d.total) * 2 * PI;
      arc(rot, next, colors[i]);
      rot = next;
    }
    if (Math.abs(rot - PI * 1.5) > 1e-6) throw Error("Share check");

    for (let j = 0; j < 240; j++) {
      const a = (j * PI) / 120 - PI / 2;
      line(
        cx + (hole + 1) * cos(a),
        cy + (hole + 1) * sin(a),
        cx + (rad - 1) * cos(a),
        cy + (rad - 1) * sin(a),
        "#f9dbee",
        j % 6 === 0 ? 2.6 : 1.25,
      );
    }
    word(tot, cx - 4, 763, 89, ink, 710, -0.053, "center", sans, 303);
    word("total tokens", cx, 816, 35, ink, 520, -0.04, "center");
    providers.forEach(([k, v], i) => {
      const x = 791,
        y = 427 + i * 174;
      line(x, y, r, y, ink, 1.8);
      disk(x + 15, y + 49, 15, colors[i]);
      word(prov(k), x + 47, y + 62, 37, ink, 600, -0.05, "left", sans, 297);
      word(pct(v), x - 2, y + 145, 83, ink, 680, -0.058, "left", sans, 348);
    });
    word(num(d.cached) + " cached input", l, 1193, 35, ink, 560, -0.045);
    word(rate + " cache hit", 627, 1193, 35, ink, 560, -0.045, "center");
    word(output + " output", r, 1193, 35, ink, 560, -0.045, "right");
    box(0, 1246, W, H - 1246, ink);
    word(span, l, 1329, 48, paper, 600, -0.05);
    word(
      d.sessions == null
        ? timeLabel + " in a row"
        : count(d.sessions) + (d.sessions === 1 ? " session" : " sessions"),
      r,
      1329,
      48,
      paper,
      600,
      -0.05,
      "right",
    );
    word(scope, l, 1391, 33, paper, 450, -0.028);
    word(
      active + (active === 1 ? " active day" : " active days"),
      r,
      1391,
      33,
      paper,
      450,
      -0.028,
      "right",
    );
  }
  if (style === "chart") {
    const ink = "#fafafa",
      muted = "#bbb9c6",
      pink = "#f590ca",
      l = 64,
      r = 1136,
      base = 897,
      top = 545;
    const colors = ["#ff9877", "#b69aff", "#f3f4fa", "#85f5e7"];
    box(0, 0, W, H, "#100f16");
    word("Usage Wrapped", l, 102, 57, pink, 720, -0.053);
    word(span, r, 70, 30, ink, 540, -0.02, "right");
    word(scope, r, 116, 27, muted, 500, -0.015, "right");
    line(l, 161, r, 161, "#494550", 1.8);
    word(tot, l - 9, 350, 171, ink, 700, -0.065, "left", sans, 550);
    word("tokens processed", r, 250, 46, ink, 580, -0.055, "right", sans, 461);
    word(num(d.cached) + " cached input", r, 305, 33, muted, 480, -0.035, "right");
    word(
      rate + " cache hit  ·  " + output + " output",
      r,
      351,
      30,
      muted,
      480,
      -0.03,
      "right",
      sans,
      445,
    );
    line(l, 410, r, 410, "#494550", 1.8);
    word("Daily tokens by provider", l, 481, 42, ink, 630, -0.046, "left", sans, 486);
    word(
      "Peak of " + num(peak.total) + " on " + day(peak.date),
      r,
      480,
      33,
      muted,
      460,
      -0.03,
      "right",
      sans,
      485,
    );
    const left = 177,
      cols = providers.map(([k]) =>
        days.map((v) =>
          k === "other"
            ? v.total -
              providers.filter(([key]) => key !== k).reduce((tot, [key]) => tot + (v[key] || 0), 0)
            : v[k] || 0,
        ),
      );
    const high = max(...cols.flat());
    const x = (i) =>
        days.length === 1 ? (left + r) / 2 : left + ((r - left) * i) / (days.length - 1),
      y = (v) => base - ((base - top) * v) / high;
    for (let i = 0; i <= 4; i++) {
      const v = (i * high) / 4;
      line(left, y(v), r, y(v), "#3a3646", 1.6);
      issue(num(v, 2), left - 19, y(v) + 8, 24, muted, "right", 500, 98);
    }
    for (const i of ticks)
      word(
        day(days[i].date),
        x(i),
        940,
        25,
        muted,
        450,
        -0.02,
        days.length === 1
          ? "center"
          : i === 0
            ? "left"
            : i === days.length - 1
              ? "right"
              : "center",
      );
    cols.forEach((col, i) => {
      const [key, v] = providers[i];
      if (col.reduce((n, b) => n + b, 0) !== v) throw Error("Series total mismatch");
      const a = l + (i * (r - l + 32)) / cols.length,
        color = colors[i];
      const path = new Path2D();
      col.forEach((n, j) => {
        if (j === 0) path.moveTo(x(j), y(n));
        else path.lineTo(x(j), y(n));
      });
      g.strokeStyle = color;
      g.lineWidth = 4.6;
      g.lineJoin = "round";
      g.stroke(path);
      const j = col.indexOf(max(...col));
      disk(x(j), y(col[j]), 7, color);
      path.lineTo(x(days.length - 1), base);
      path.lineTo(x(0), base);
      path.closePath();
      const grad = g.createLinearGradient(0, top, 0, base);
      grad.addColorStop(0, color + "82");
      grad.addColorStop(1, color + "0a");
      g.fillStyle = grad;
      g.fill(path);
      disk(a + 11, 1020, 11, color);
      word(prov(key), a + 35, 1031, 32, ink, 540, -0.03, "left", sans, 205);
      word(num(v), a, 1096, 49, color, 600, -0.04, "left", sans, 221);
      word(pct(v), a, 1145, 31, muted);
    });
    line(l, 1201, r, 1201, "#494550", 1.8);
    const summary = [
      [String(active), "Active days"],
      [timeLabel, "Longest streak"],
      d.sessions ? [count(d.sessions), "Sessions"] : [day(peak.date), "Peak day"],
    ];
    summary.forEach(([a, b], i) => {
      const x = l + i * 370;
      word(a, x, 1312, 68, ink, 620, -0.055, "left", sans, 315);
      word(b, x, 1369, 32, muted);
    });
  }
  return c;
}
