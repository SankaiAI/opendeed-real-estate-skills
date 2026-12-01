#!/usr/bin/env python3
"""Build a single-file, shareable HTML report deck from an OpenDeed report JSON.

Usage:
  python build_deck.py report.json [-o out.html] [--strict] [--check]

The output has zero network dependencies: CSS, JS and data are inlined, so it renders as a
Claude HTML artifact, a local file, a static-host page, or prints to PDF one sheet per page.
"""
from __future__ import annotations

import argparse
import html
import json
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))

from copy_lint import lint  # noqa: E402
from validate_report import validate  # noqa: E402

ASSETS = HERE.parent / "assets"
JS_ORDER = ["deck-format.js", "deck-charts.js", "deck-slides.js", "deck-core.js"]


def check(report: dict) -> tuple[list[str], list[str]]:
    issues = validate(report)
    lint_err, lint_warn = lint(report)
    return issues.errors + lint_err, issues.warnings + lint_warn


def embed_json(report: dict) -> str:
    # Escaping "<" keeps "</script>" and "<!--" inside strings from closing the data block.
    return json.dumps(report, ensure_ascii=False, indent=1).replace("<", "\\u003c")


DEFAULT_THEME_BY_KIND = {
    "property_due_diligence": "knight-wealth",
    "market_comparison": "cbre-research",
    "comps_screen": "ft-broadsheet",
    "custom": "knight-wealth",
}


def resolve_theme(meta: dict) -> str:
    return meta.get("theme") or DEFAULT_THEME_BY_KIND.get(meta.get("kind", ""), "knight-wealth")


def assemble(report: dict) -> str:
    shell = (ASSETS / "shell.html").read_text(encoding="utf-8")
    css = (ASSETS / "deck.css").read_text(encoding="utf-8")
    js = "\n".join((ASSETS / name).read_text(encoding="utf-8") for name in JS_ORDER)
    meta = report["meta"]
    title = meta["title"] + (" \u2014 " + meta["subtitle"] if meta.get("subtitle") else "")
    theme = resolve_theme(meta)
    out = shell.replace("{{TITLE}}", html.escape(title))
    out = out.replace('data-theme="plat"', f'data-theme="{html.escape(theme)}"')
    out = out.replace('lang="en"', 'lang="zh-CN"' if meta.get("lang") == "zh" else 'lang="en"')
    out = out.replace("{{CSS}}", css).replace("{{JS}}", js)
    return out.replace("{{REPORT_JSON}}", embed_json(report))  # data last: never re-scanned


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("report", type=Path)
    ap.add_argument("-o", "--out", type=Path, help="output .html (default: next to the JSON)")
    ap.add_argument("--strict", action="store_true", help="treat warnings as errors")
    ap.add_argument("--check", action="store_true", help="validate only, do not write HTML")
    args = ap.parse_args(argv)

    try:
        report = json.loads(args.report.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError) as exc:
        print(f"error: cannot read {args.report}: {exc}", file=sys.stderr)
        return 2

    errors, warnings = check(report)
    for w in warnings:
        print(f"warning  {w}")
    for e in errors:
        print(f"error    {e}")
    if errors or (args.strict and warnings):
        print(f"\n{len(errors)} error(s), {len(warnings)} warning(s). Fix the report JSON and rebuild.")
        return 1
    if args.check:
        print(f"ok: {len(report.get('slides', []))} slides, {len(warnings)} warning(s)")
        return 0

    out = args.out or args.report.with_suffix(".html")
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(assemble(report), encoding="utf-8")
    sheets = sum(1 for s in report["slides"] if s.get("type") != "sources") + 1
    print(f"wrote {out} ({out.stat().st_size // 1024} KB, {sheets} sheets, {len(warnings)} warning(s))")
    return 0


if __name__ == "__main__":
    sys.exit(main())
