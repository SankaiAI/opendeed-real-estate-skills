"""Structural and statistical validation for OpenDeed report JSON (schema opendeed.report/v1).

Stdlib only so the skill works anywhere Python 3.8+ is installed.
Returns (errors, warnings); errors block the build.
"""
from __future__ import annotations

import re
from typing import Any

SCHEMA = "opendeed.report/v1"
KINDS = {"property_due_diligence", "market_comparison", "comps_screen", "custom"}
THEMES = {
    "knight-wealth",
    "savills-arch",
    "cbre-research",
    "ft-broadsheet",
    "obsidian-exec",
    # Legacy aliases kept for backward compatibility
    "plat",
    "diazo",
    "projector",
}
LANGS = {"en", "zh"}
FORMATS = {"usd", "usd_compact", "usd_sqft", "pct", "pct_change", "pp", "int", "dec1",
           "ratio", "index", "year", "date", "text"}
TYPES = {"cover", "section", "finding", "facts", "table", "price_position", "appraisal_history",
         "trend", "comparison", "gaps", "text", "sources"}
DATA_TYPES = {"finding", "facts", "table", "price_position", "appraisal_history", "trend", "comparison"}
MONEY = {"usd", "usd_compact", "usd_sqft"}
TEXT_KEYS = {"pin", "parcel_number", "zip", "zip5", "zcta"}
ISO_DATE = re.compile(r"^\d{4}-\d{2}-\d{2}$")
SLUG = re.compile(r"^[a-z0-9][a-z0-9-]{0,47}$")


class Issues:
    def __init__(self) -> None:
        self.errors: list[str] = []
        self.warnings: list[str] = []

    def err(self, where: str, msg: str) -> None:
        self.errors.append(f"{where}: {msg}")

    def warn(self, where: str, msg: str) -> None:
        self.warnings.append(f"{where}: {msg}")


def check_value(raw: Any, fmt: str | None, where: str, out: Issues, flagged: bool = False) -> None:
    """A value is a number/string or {v, fmt?, na?, lineage_id?}. Missing data must carry a reason."""
    if raw is None:
        out.err(where, 'missing value must be {"v": null, "na": "<reason>"}, never bare null')
        return
    if isinstance(raw, dict):
        fmt = raw.get("fmt", fmt)
        if raw.get("v") is None and not str(raw.get("na") or "").strip():
            out.err(where, 'null value needs an "na" reason (shown as N/A with a footnote)')
        raw = raw.get("v")
    if fmt and fmt not in FORMATS:
        out.err(where, f"unknown fmt '{fmt}'")
    if raw == 0 and fmt in MONEY and not flagged:
        out.err(where, "$0 is never a market value; use null + na, or put it in a flagged table row")


def check_meta(rep: dict, out: Issues) -> None:
    m = rep.get("meta")
    if not isinstance(m, dict):
        out.err("meta", "required object")
        return
    for key in ("title", "as_of", "kind"):
        if not m.get(key):
            out.err("meta", f"'{key}' is required")
    if m.get("kind") and m["kind"] not in KINDS:
        out.err("meta.kind", f"must be one of {sorted(KINDS)}")
    if m.get("as_of") and not ISO_DATE.match(str(m["as_of"])):
        out.err("meta.as_of", "use YYYY-MM-DD")
    if m.get("theme", "plat") not in THEMES:
        out.err("meta.theme", f"must be one of {sorted(THEMES)}")
    if m.get("lang", "en") not in LANGS:
        out.err("meta.lang", f"must be one of {sorted(LANGS)}")
    if not m.get("caveats"):
        out.err("meta.caveats", "list the statistical caveats returned by the MCP tools")
    if m.get("is_demo"):
        out.warn("meta.is_demo", "demo data: the deck will carry a red demo band; never share as research")
    for i, link in enumerate(m.get("links") or []):
        if not str(link.get("url", "")).startswith("https://"):
            out.err(f"meta.links[{i}]", "url must be https")


def check_sources(rep: dict, out: Issues) -> set[str]:
    ids: set[str] = set()
    srcs = rep.get("sources")
    if not srcs:
        out.err("sources", "at least one source is required (copy sources[] from the MCP payloads)")
        return ids
    for i, s in enumerate(srcs):
        where = f"sources[{i}]"
        for key in ("id", "name", "publisher", "landing_url"):
            if not s.get(key):
                out.err(where, f"'{key}' is required")
        if s.get("id") in ids:
            out.err(where, f"duplicate id '{s.get('id')}'")
        ids.add(s.get("id"))
        if not str(s.get("landing_url", "")).startswith("https://"):
            out.err(where, "landing_url must be an https link")
        if s.get("license_status") != "verified":
            out.err(where, "only license_status = verified sources may appear in a shared report")
    return ids


def check_slide_values(s: dict, where: str, out: Issues) -> None:
    t = s.get("type")
    if t == "cover":
        for i, r in enumerate(s.get("facts") or []):
            check_value(r.get("value"), r.get("fmt"), f"{where}.facts[{i}]", out)
    elif t == "finding":
        for i, p in enumerate(s.get("points") or []):
            check_value(p.get("value"), p.get("fmt"), f"{where}.points[{i}]", out)
    elif t == "facts":
        for g, grp in enumerate(s.get("groups") or []):
            for i, r in enumerate(grp.get("rows") or []):
                check_value(r.get("value"), r.get("fmt"), f"{where}.groups[{g}].rows[{i}]", out)
    elif t == "table":
        check_table(s, where, out)
    elif t == "comparison":
        areas = s.get("areas") or []
        for i, m in enumerate(s.get("metrics") or []):
            vals = m.get("values") or []
            if len(vals) != len(areas):
                out.err(f"{where}.metrics[{i}]", "values must align 1:1 with areas")
            for k, v in enumerate(vals):
                check_value(v, m.get("fmt"), f"{where}.metrics[{i}].values[{k}]", out)
    elif t == "price_position":
        check_price_position(s, where, out)
    elif t == "trend":
        check_trend(s, where, out)
    elif t == "appraisal_history":
        years = [y.get("year") for y in s.get("years") or []]
        if years != sorted(years) or not all(isinstance(y, int) for y in years):
            out.err(where, "years must be integers in ascending order")


def check_table(s: dict, where: str, out: Issues) -> None:
    cols = s.get("columns") or []
    keys = [c.get("key") for c in cols]
    for c in cols:
        if c.get("fmt") and c["fmt"] not in FORMATS:
            out.err(f"{where}.columns", f"unknown fmt '{c['fmt']}'")
    for r, row in enumerate(s.get("rows") or []):
        cells = row.get("cells") or {}
        for c in cols:
            key = c.get("key")
            if key not in cells:
                out.err(f"{where}.rows[{r}]", f"missing cell '{key}'")
                continue
            check_value(cells[key], c.get("fmt"), f"{where}.rows[{r}].{key}", out, bool(row.get("flag")))
            raw = cells[key].get("v") if isinstance(cells[key], dict) else cells[key]
            if key in TEXT_KEYS and raw is not None and not isinstance(raw, str):
                out.err(f"{where}.rows[{r}].{key}", "parcel numbers and ZIPs must be strings (keep leading zeros)")
        extra = set(cells) - set(keys)
        if extra:
            out.warn(f"{where}.rows[{r}]", f"cells not shown by any column: {sorted(extra)}")


def check_price_position(s: dict, where: str, out: Issues) -> None:
    comps = [c for c in s.get("comps") or [] if isinstance(c.get("v"), (int, float))]
    if not comps:
        out.err(where, "comps[] needs at least one sale with a numeric v")
    if any(c.get("v") == 0 for c in comps):
        out.err(where, "$0 transfers are not comparable sales")
    n = s.get("sample_n")
    if not isinstance(n, int):
        out.err(where, "sample_n is required (from search_recent_sales summary)")
    elif n < 10 and not (s.get("note") and s.get("note_kind") == "warning"):
        out.err(where, f"sample_n={n} < 10: add a note with note_kind='warning' about high variance")
    for i, m in enumerate(s.get("markers") or []):
        if m.get("kind") not in {"subject", "asking", "appraisal", "reference"}:
            out.err(f"{where}.markers[{i}]", "kind must be subject | asking | appraisal | reference")


def check_trend(s: dict, where: str, out: Issues) -> None:
    norm = s.get("normalization")
    if norm not in {"raw", "base_100", "pct_change"}:
        out.err(where, "normalization must be raw | base_100 | pct_change")
    label = str(s.get("unit_label") or "")
    if not label:
        out.err(where, "unit_label is required so readers know what the axis measures")
    elif norm == "base_100" and "100" not in label:
        out.err(where, "base_100 charts must say what equals 100 in unit_label")
    for i, ser in enumerate(s.get("series") or []):
        dates = [p[0] for p in ser.get("points") or []]
        if dates != sorted(dates) or not all(ISO_DATE.match(str(d)) for d in dates):
            out.err(f"{where}.series[{i}]", "points must be [YYYY-MM-DD, value] in date order")


def validate(rep: dict) -> Issues:
    out = Issues()
    if rep.get("schema") != SCHEMA:
        out.err("schema", f"must be '{SCHEMA}'")
    check_meta(rep, out)
    src_ids = check_sources(rep, out)
    slides = rep.get("slides") or []
    if not slides or slides[0].get("type") != "cover":
        out.err("slides", "the first slide must be a cover")
    seen: set[str] = set()
    for i, s in enumerate(slides):
        where = f"slides[{i}]({s.get('id', '?')})"
        t = s.get("type")
        if t not in TYPES:
            out.err(where, f"unknown type '{t}'")
            continue
        if t == "sources":
            out.warn(where, "the sources sheet is generated automatically; this entry is ignored")
            continue
        sid = str(s.get("id", ""))
        if not SLUG.match(sid) or sid in seen:
            out.err(where, "id must be a unique lowercase slug")
        seen.add(sid)
        if t != "cover" and not s.get("title"):
            out.err(where, "title is required: write the finding as a sentence")
        if t in DATA_TYPES:
            refs = s.get("sources") or []
            if not refs:
                out.err(where, "data slides must cite sources[] ids")
            for ref in refs:
                if ref not in src_ids:
                    out.err(where, f"unknown source id '{ref}'")
        check_slide_values(s, where, out)
    if len(slides) > 14:
        out.warn("slides", f"{len(slides)} sheets; shared reports read best at 6 to 12")
    return out
