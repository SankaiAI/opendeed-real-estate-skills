#!/usr/bin/env node
/**
 * Zero-dependency HTML -> 16:9 PDF exporter for OpenDeed report decks.
 * Uses locally installed Chrome / Edge / Chromium headless print-to-pdf.
 */
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

const BROWSER_CANDIDATES = {
  win32: [
    process.env.OPENDEED_BROWSER,
    "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
    "C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe",
    path.join(process.env.LOCALAPPDATA || "", "Google\\Chrome\\Application\\chrome.exe"),
    "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe",
    "C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe",
  ],
  darwin: [
    process.env.OPENDEED_BROWSER,
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    "/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge",
    "/Applications/Chromium.app/Contents/MacOS/Chromium",
  ],
  linux: [
    process.env.OPENDEED_BROWSER,
    "/usr/bin/google-chrome",
    "/usr/bin/google-chrome-stable",
    "/usr/bin/chromium",
    "/usr/bin/chromium-browser",
    "/usr/bin/microsoft-edge",
  ],
};

export function findBrowser(platform = process.platform) {
  const list = (BROWSER_CANDIDATES[platform] || BROWSER_CANDIDATES.linux).filter(Boolean);
  for (const p of list) {
    if (fs.existsSync(p)) return p;
  }
  return null;
}

export function exportHtmlToPdf(htmlPath, pdfPath, { browserPath } = {}) {
  const absHtml = path.resolve(htmlPath);
  if (!fs.existsSync(absHtml)) throw new Error(`HTML file not found: ${absHtml}`);
  const absPdf = path.resolve(pdfPath || absHtml.replace(/\.html?$/i, ".pdf"));
  const browser = browserPath || findBrowser();
  if (!browser) {
    throw new Error("No local Chrome/Edge/Chromium found. Set OPENDEED_BROWSER or install Chrome/Edge.");
  }

  fs.mkdirSync(path.dirname(absPdf), { recursive: true });
  const args = [
    "--headless=new",
    "--disable-gpu",
    "--no-first-run",
    "--no-default-browser-check",
    "--no-pdf-header-footer",
    "--virtual-time-budget=3000",
    `--print-to-pdf=${absPdf}`,
    pathToFileURL(absHtml).href,
  ];
  execFileSync(browser, args, { stdio: "pipe", timeout: 45_000 });

  if (!fs.existsSync(absPdf)) throw new Error(`Browser exited without writing PDF: ${absPdf}`);
  const head = fs.readFileSync(absPdf).subarray(0, 5).toString("ascii");
  if (head !== "%PDF-") throw new Error(`Output file is not a valid PDF: ${absPdf}`);

  return {
    status: "ok",
    html_path: absHtml,
    pdf_path: absPdf,
    size_bytes: fs.statSync(absPdf).size,
    browser,
  };
}

export function main(argv = process.argv.slice(2)) {
  const positional = [];
  let asJson = false;
  for (const a of argv) {
    if (a === "--json") asJson = true;
    else positional.push(a);
  }
  if (!positional[0]) {
    console.error("Usage: node export-pdf.mjs <report.html> [out.pdf] [--json]");
    return 2;
  }
  const res = exportHtmlToPdf(positional[0], positional[1]);
  console.log(asJson ? JSON.stringify(res, null, 2) : `wrote ${res.pdf_path} (${Math.round(res.size_bytes / 1024)} KB)`);
  return 0;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    process.exit(main());
  } catch (err) {
    console.error(JSON.stringify({ status: "error", message: String(err?.message || err) }));
    process.exit(1);
  }
}
