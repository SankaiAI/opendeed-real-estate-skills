#!/usr/bin/env python3
"""Zero-dependency HTML -> 16:9 PDF exporter using local Chrome / Edge / Chromium (stdlib only)."""
from __future__ import annotations

import argparse
import json
import os
import subprocess
import sys
from pathlib import Path


def find_browser() -> str | None:
    env = os.environ.get("OPENDEED_BROWSER")
    if env and Path(env).exists():
        return env
    if sys.platform == "win32":
        candidates = [
            r"C:\Program Files\Google\Chrome\Application\chrome.exe",
            r"C:\Program Files (x86)\Google\Chrome\Application\chrome.exe",
            str(Path(os.environ.get("LOCALAPPDATA", "")) / r"Google\Chrome\Application\chrome.exe"),
            r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe",
            r"C:\Program Files\Microsoft\Edge\Application\msedge.exe",
        ]
    elif sys.platform == "darwin":
        candidates = [
            "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
            "/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge",
            "/Applications/Chromium.app/Contents/MacOS/Chromium",
        ]
    else:
        candidates = ["/usr/bin/google-chrome", "/usr/bin/google-chrome-stable",
                      "/usr/bin/chromium", "/usr/bin/chromium-browser", "/usr/bin/microsoft-edge"]
    return next((c for c in candidates if c and Path(c).exists()), None)


def export_html_to_pdf(html_path: Path | str, pdf_path: Path | str | None = None, *, browser: str | None = None) -> dict:
    src = Path(html_path).resolve()
    if not src.exists():
        raise FileNotFoundError(f"HTML file not found: {src}")
    dst = Path(pdf_path).resolve() if pdf_path else src.with_suffix(".pdf")
    exe = browser or find_browser()
    if not exe:
        raise RuntimeError("No local Chrome/Edge/Chromium found. Set OPENDEED_BROWSER or install Chrome/Edge.")
    dst.parent.mkdir(parents=True, exist_ok=True)
    cmd = [
        exe,
        "--headless=new",
        "--disable-gpu",
        "--no-first-run",
        "--no-default-browser-check",
        "--no-pdf-header-footer",
        "--virtual-time-budget=3000",
        f"--print-to-pdf={dst}",
        src.as_uri(),
    ]
    subprocess.run(cmd, check=True, capture_output=True, timeout=45)
    if not dst.exists() or dst.read_bytes()[:5] != b"%PDF-":
        raise RuntimeError(f"Browser did not produce a valid PDF at {dst}")
    return {"status": "ok", "html_path": str(src), "pdf_path": str(dst), "size_bytes": dst.stat().st_size, "browser": exe}


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("html", type=Path)
    ap.add_argument("pdf", type=Path, nargs="?")
    ap.add_argument("--json", action="store_true")
    args = ap.parse_args(argv)
    res = export_html_to_pdf(args.html, args.pdf)
    print(json.dumps(res, indent=2) if args.json else f"wrote {res['pdf_path']} ({res['size_bytes'] // 1024} KB)")
    return 0


if __name__ == "__main__":
    sys.exit(main())
