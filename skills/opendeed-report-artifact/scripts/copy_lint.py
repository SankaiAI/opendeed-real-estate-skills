"""Copy lint: catches the phrasing and typographic tells of machine-written reports,
plus wording that breaks OpenDeed's statistical guardrails. Stdlib only."""
from __future__ import annotations

import re
from typing import Any, Iterator

SKIP_KEYS = {"id", "url", "landing_url", "license_url", "lineage_id", "type", "fmt", "kind",
             "schema", "theme", "lang", "key", "align", "sources", "note_kind", "normalization",
             "axis_fmt", "value_fmt", "better", "as_of", "highlight"}

EMOJI = re.compile("[\U0001F300-\U0001FAFF\U00002600-\U000027BF\U0001F000-\U0001F2FF\uFE0F]")
ARROW = re.compile(r"(\u2192|->|=>|\u27f6)")

# Phrases that read as filler or sales copy in a research report.
FILLER_EN = [
    "delve", "dive in", "dive into", "deep dive", "let's", "comprehensive", "in conclusion",
    "unlock", "nestled", "game-changer", "game changer", "seamless", "it's worth noting",
    "it is worth noting", "in today's", "elevate", "boasts", "stunning", "dream home",
    "hidden gem", "a testament to", "navigate the", "whether you're", "look no further",
    "rest assured", "in the realm of", "tapestry", "vibrant", "bustling", "key takeaways",
    "at the end of the day", "harness", "empower",
]
FILLER_ZH = ["赋能", "深度解析", "全方位", "一站式", "让我们", "总而言之", "值得注意的是", "打造",
             "助力", "揭秘", "干货", "重磅", "颠覆", "震撼", "一文读懂", "宝藏"]

# Wording that contradicts the data's meaning (see opendeed-market-comparison guardrails).
GUARDRAIL = [
    (re.compile(r"\bnet migration\b", re.I), "population change is not net migration"),
    (re.compile(r"(?<!not a )(?<!not )\b(net )?cap rate\b", re.I), "gross rent yield is not a cap rate"),
    (re.compile(r"\btax(es)?( bill| owed| payment)?s?( of| is| was| would be)?\s*(about |around |roughly )?\$\d", re.I),
     "appraised value is not a tax bill; do not state tax dollars"),
    (re.compile(r"\$[\d,.]+\s*[KkMm]?\s*(per year |a year |annually )?in (property )?tax", re.I),
     "appraised value is not a tax bill; do not state tax dollars"),
    (re.compile(r"\baverage (of )?(the )?medians?\b", re.I), "never average medians across areas"),
    (re.compile(r"\bhpi\b[^.]{0,40}\$", re.I), "FHFA HPI is an index (2000 = 100), not dollars"),
    (re.compile(r"\b(guaranteed|will appreciate|can't lose|safe bet)\b", re.I), "no forecasts or promises"),
]
ACRONYMS = {"FHFA", "HPI", "ACS", "LEHD", "LODES", "OSPI", "SBAC", "ZCTA", "USPS", "GTFS",
            "MOE", "HOA", "ADU", "NWMLS", "PIN", "RCW", "MCP", "USD", "CSV", "URL", "ELA"}
CAPS_WORD = re.compile(r"\b[A-Z]{5,}\b")


def walk(node: Any, path: str = "") -> Iterator[tuple[str, str]]:
    if isinstance(node, dict):
        for k, v in node.items():
            if k not in SKIP_KEYS:
                yield from walk(v, f"{path}.{k}" if path else k)
    elif isinstance(node, list):
        for i, v in enumerate(node):
            yield from walk(v, f"{path}[{i}]")
    elif isinstance(node, str):
        yield path, node


def lint(rep: dict) -> tuple[list[str], list[str]]:
    errors: list[str] = []
    warnings: list[str] = []
    for path, text in walk({k: v for k, v in rep.items() if k != "sources"}):
        low = text.lower()
        if EMOJI.search(text):
            errors.append(f"{path}: remove emoji")
        if ARROW.search(text):
            errors.append(f"{path}: remove arrows; say the relationship in words")
        if "!" in text or "\uff01" in text:
            errors.append(f"{path}: no exclamation marks in a research report")
        for rx, why in GUARDRAIL:
            if rx.search(text):
                errors.append(f"{path}: {why}")
        for word in FILLER_EN:
            if re.search(r"(?<![a-z])" + re.escape(word) + r"(?![a-z])", low):
                warnings.append(f"{path}: filler phrase '{word}'")
        for word in FILLER_ZH:
            if word in text:
                warnings.append(f"{path}: filler phrase '{word}'")
        if " \u00b7 " in text or " | " in text:
            warnings.append(f"{path}: separator strings ('A \u00b7 B'); write a sentence or use a table")
        if path.endswith("title") or path.endswith("statement"):
            caps = [w for w in CAPS_WORD.findall(text) if w not in ACRONYMS]
            if caps:
                warnings.append(f"{path}: all-caps words {caps}; use sentence case")
            if text.rstrip().endswith(("?", "\uff1f")):
                warnings.append(f"{path}: titles state findings; avoid rhetorical questions")
            limit = 160 if path.endswith("statement") else 110
            if len(text) > limit:
                warnings.append(f"{path}: {len(text)} chars; keep it under {limit}")
    return errors, warnings
