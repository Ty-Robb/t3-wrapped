import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { join, resolve } from "node:path";
import { homedir, tmpdir } from "node:os";
import { parseArgs } from "node:util";
import { pathToFileURL } from "node:url";
import { execFileSync } from "node:child_process";
import usage from "./usage.js";
import templates from "./templates.js";

const source = (name) => readFileSync(new URL(name, import.meta.url), "utf8");
const home = homedir();
const cache = "usage-summary-cache-v1.json";

function readSummary(input) {
  let raw;
  try {
    raw = readFileSync(input, "utf8");
  } catch {
    throw new Error(
      "Could not read " +
        cache +
        ". Open Usage on the T3 server, wait for the scan and retry. Use --input for another saved summary.",
    );
  }
  let data;
  try {
    data = JSON.parse(raw);
  } catch {
    throw new Error("Invalid JSON. Wait for the usage summary to finish saving and retry.");
  }
  return data;
}

function findBrowser() {
  if (process.env.CHROME_PATH) return process.env.CHROME_PATH;
  const apps = ["/Applications", join(home, "Applications")].flatMap((dir) =>
    ["Google Chrome", "Chromium", "Microsoft Edge", "Brave Browser"].map((app) =>
      join(dir, app + ".app", "Contents", "MacOS", app),
    ),
  );
  const win = [process.env.LOCALAPPDATA, process.env.ProgramFiles, process.env["ProgramFiles(x86)"]]
    .filter(Boolean)
    .flatMap((dir) => [
      join(dir, "Google/Chrome/Application/chrome.exe"),
      join(dir, "Microsoft/Edge/Application/msedge.exe"),
    ]);
  const linux = [
    "/usr/bin/google-chrome",
    "/usr/bin/chromium",
    "/usr/bin/chromium-browser",
    "/usr/bin/microsoft-edge",
    "/snap/bin/chromium",
  ];
  const installed = [...apps, ...win, ...linux].find((p) => existsSync(p));
  if (installed) return installed;
  const root =
    process.env.PLAYWRIGHT_BROWSERS_PATH ||
    (process.platform === "darwin"
      ? join(home, "Library/Caches/ms-playwright")
      : process.platform === "win32"
        ? join(process.env.LOCALAPPDATA || home, "ms-playwright")
        : join(home, ".cache/ms-playwright"));
  if (!existsSync(root)) return;
  const binaries = [
    "chrome-headless-shell-mac-arm64/chrome-headless-shell",
    "chrome-headless-shell-mac-x64/chrome-headless-shell",
    "chrome-headless-shell-linux64/chrome-headless-shell",
    "chrome-headless-shell-win64/chrome-headless-shell.exe",
  ];
  return readdirSync(root)
    .filter((d) => /^chromium_headless_shell-\d+$/.test(d))
    .sort((a, b) => b.localeCompare(a, "en", { numeric: true }))
    .flatMap((dir) => binaries.map((file) => join(root, dir, file)))
    .find((p) => existsSync(p));
}

// Only the reader's allowlisted aggregates are embedded. Keep the report portable even without Chrome.
function html(data, exporting = false) {
  const payload = JSON.stringify(data).replaceAll("<", "\\u003c");
  const drawAll = `
    const data=JSON.parse(document.getElementById("report").textContent)
    for(const style of Object.keys(styles)){
      const item=document.createElement("pre")
      item.textContent=style+"="+renderCard(style,data).toDataURL()
      document.body.appendChild(item)
    }`;
  const page = source("index.html");
  const slot = />\s*null\s*<\/script>/;
  if (!slot.test(page)) throw new Error("Missing report data slot in index.html.");
  return page
    .replace(slot, () => ">" + payload + "</script>")
    .replace(
      /<script src="([a-z]+\.js)"><\/script>/g,
      (_, name) =>
        "<script>" + (exporting && name === "app.js" ? drawAll : source(name)) + "</script>",
    );
}

function exportCards(browser, data) {
  const temp = mkdtempSync(join(tmpdir(), "wrapped-"));
  try {
    const file = join(temp, "render.html");
    writeFileSync(file, html(data, true), { mode: 0o600 });
    const dom = execFileSync(
      browser,
      [
        "--headless",
        "--no-first-run",
        "--no-default-browser-check",
        "--disable-background-networking",
        "--disable-sync",
        "--disable-extensions",
        "--disable-component-update",
        "--disable-gpu",
        "--user-data-dir=" + join(temp, "profile"),
        "--dump-dom",
        pathToFileURL(file).href,
      ],
      {
        encoding: "utf8",
        stdio: ["ignore", "pipe", "pipe"],
        maxBuffer: 96 * 1024 * 1024,
        timeout: 90000,
      },
    );
    const images = new Map();
    for (const [, id, encoded] of dom.matchAll(
      /<pre>([a-z]+)=data:image\/png;base64,([A-Za-z0-9+/=]+)<\/pre>/g,
    )) {
      const png = Buffer.from(encoded, "base64");
      if (
        png.subarray(0, 8).toString("hex") === "89504e470d0a1a0a" &&
        png.readUInt32BE(16) === 2400 &&
        png.readUInt32BE(20) === 2880
      )
        images.set(id, png);
    }
    if (!Object.keys(templates.styles).every((id) => images.has(id)))
      throw new Error("Missing images");
    return images;
  } finally {
    rmSync(temp, { recursive: true, force: true, maxRetries: 3 });
  }
}

function main() {
  const { values } = parseArgs({
    options: {
      demo: { type: "boolean" },
      input: { type: "string", multiple: true },
      out: { type: "string" },
      "html-only": { type: "boolean" },
      help: { type: "boolean" },
    },
  });
  if (values.help) {
    console.log(
      "node make.mjs [--demo | --input summary.json ...] [--out parent-directory] [--html-only]",
    );
    return;
  }
  if (values.demo && values.input !== undefined)
    throw new Error("Choose --demo or --input separately.");
  const inputs = values.input ?? [
    join(process.env.T3CODE_HOME || join(home, ".t3"), "userdata", cache),
  ];
  const data = values.demo ? usage.exampleUsage() : usage.readUsage(...inputs.map(readSummary));
  const parent = resolve(values.out ?? join(home, "Downloads"));
  mkdirSync(parent, { recursive: true });
  const dir = mkdtempSync(
    join(parent, (data.example ? "Sample-" : "") + "Wrapped-" + data.year + "-"),
  );
  const write = (name, content) =>
    writeFileSync(join(dir, name), content, { mode: 0o600, flag: "wx" });
  const report = data.example ? "sample.html" : "personal.html";
  write(report, html(data));
  const prefix = data.example
    ? "Sample data"
    : data.machines === 1
      ? "Local usage"
      : "Usage across " + data.machines + " machines";
  const caption =
    prefix +
    " from " +
    data.first +
    " to " +
    data.last +
    ". " +
    data.total.toLocaleString("en-GB") +
    " tokens across " +
    data.active +
    " active " +
    (data.active === 1 ? "day" : "days") +
    ". Longest streak of " +
    data.streak +
    " " +
    (data.streak === 1 ? "day" : "days") +
    ".";
  write("alt-text.txt", caption + "\n");
  console.log(prefix + " · " + data.first + " to " + data.last + "\n" + join(dir, report));
  if (values["html-only"]) return;
  let images;
  try {
    const browser = findBrowser();
    if (browser) images = exportCards(browser, data);
  } catch {
    /* Keep the local report usable when the browser cannot run headless. */
  }
  if (!images) {
    console.warn(
      "No PNGs exported. Open the HTML report and download each style, or set CHROME_PATH to a working Chrome or Chromium executable and retry.",
    );
    process.exitCode = 2;
    return;
  }
  for (const id of Object.keys(templates.styles))
    write(
      (data.example ? "sample-" : "") + "wrapped-" + data.year + "-" + id + ".png",
      images.get(id),
    );
  console.log("Saved five PNGs and alt text beside the report.");
}
try {
  main();
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
