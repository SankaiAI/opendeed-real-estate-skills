"""Unit tests for validate_report, copy_lint, and build_deck (stdlib unittest only)."""
from __future__ import annotations

import copy
import json
import sys
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "scripts"))

import build_deck  # noqa: E402

EXAMPLE = ROOT / "examples" / "bellevue-1524059007.report.json"


def load_example() -> dict:
    return json.loads(EXAMPLE.read_text(encoding="utf-8"))


class DeckTests(unittest.TestCase):
    def test_example_passes_strict(self) -> None:
        errors, warnings = build_deck.check(load_example())
        self.assertEqual(errors, [])
        self.assertEqual(warnings, [])

    def test_rejects_bare_null_and_zero_dollars(self) -> None:
        rep = load_example()
        rep["slides"][1]["points"][0]["value"] = None
        rep["slides"][1]["points"][1]["value"] = {"v": 0, "fmt": "usd"}
        errors, _ = build_deck.check(rep)
        self.assertTrue(any("bare null" in e for e in errors))
        self.assertTrue(any("$0 is never" in e for e in errors))

    def test_allows_zero_dollars_in_flagged_transfer_row(self) -> None:
        rep = load_example()
        errors, _ = build_deck.check(rep)
        self.assertEqual(errors, [])

    def test_rejects_unverified_source(self) -> None:
        rep = load_example()
        rep["sources"][0]["license_status"] = "restricted"
        errors, _ = build_deck.check(rep)
        self.assertTrue(any("verified" in e for e in errors))

    def test_rejects_small_sample_without_warning(self) -> None:
        rep = load_example()
        pp = next(s for s in rep["slides"] if s["type"] == "price_position")
        pp["sample_n"] = 6
        pp.pop("note_kind", None)
        errors, _ = build_deck.check(rep)
        self.assertTrue(any("sample_n=6 < 10" in e for e in errors))

    def test_rejects_numeric_pin_or_zip(self) -> None:
        rep = load_example()
        tbl = next(s for s in rep["slides"] if s["id"] == "comps")
        tbl["columns"].append({"key": "pin", "label": "PIN", "fmt": "text"})
        for r in tbl["rows"]:
            r["cells"]["pin"] = 1524059007
        errors, _ = build_deck.check(rep)
        self.assertTrue(any("leading zeros" in e for e in errors))

    def test_copy_lint_blocks_slop_and_guardrail_breaches(self) -> None:
        rep = copy.deepcopy(load_example())
        rep["slides"][1]["statement"] = "Great home! Net migration is booming -> 5% cap rate, tax bill of $12,000 \U0001f680"
        errors, _ = build_deck.check(rep)
        joined = "\n".join(errors)
        for expected in ("emoji", "arrows", "exclamation", "net migration", "cap rate", "tax bill"):
            self.assertIn(expected, joined)

    def test_copy_lint_warns_on_filler_en_and_zh(self) -> None:
        rep = load_example()
        rep["slides"][1]["title"] = "Let's delve into a comprehensive 深度解析 of this home"
        errors, warnings = build_deck.check(rep)
        self.assertEqual(errors, [])
        self.assertTrue(any("delve" in w for w in warnings))
        self.assertTrue(any("深度解析" in w for w in warnings))

    def test_embed_json_escapes_script_close(self) -> None:
        rep = load_example()
        rep["slides"][1]["note"] = "</script><script>alert(1)</script>"
        out = build_deck.assemble(rep)
        self.assertNotIn("</script><script>alert(1)", out)
        self.assertIn("\\u003c/script>", out)

    def test_institutional_themes_and_kind_defaults(self) -> None:
        for theme in ("knight-wealth", "savills-arch", "cbre-research", "ft-broadsheet", "obsidian-exec"):
            rep = copy.deepcopy(load_example())
            rep["meta"]["theme"] = theme
            errors, warnings = build_deck.check(rep)
            self.assertEqual(errors, [])
            self.assertEqual(warnings, [])
            html_out = build_deck.assemble(rep)
            self.assertIn(f'data-theme="{theme}"', html_out)
        self.assertEqual(build_deck.resolve_theme({"kind": "property_due_diligence"}), "knight-wealth")
        self.assertEqual(build_deck.resolve_theme({"kind": "market_comparison"}), "cbre-research")
        self.assertEqual(build_deck.resolve_theme({"kind": "comps_screen"}), "ft-broadsheet")

    def test_cli_builds_self_contained_html(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            out = Path(tmp) / "deck.html"
            rc = build_deck.main([str(EXAMPLE), "-o", str(out), "--strict"])
            self.assertEqual(rc, 0)
            text = out.read_text(encoding="utf-8")
            self.assertIn("id=\"opendeed-report\"", text)
            self.assertNotIn("{{CSS}}", text)
            self.assertNotIn("{{JS}}", text)
            self.assertNotIn("fonts.googleapis.com", text)


if __name__ == "__main__":
    unittest.main()
