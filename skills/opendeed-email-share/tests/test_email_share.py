"""Unit tests for opendeed-email-share (stdlib unittest only)."""
from __future__ import annotations

import argparse
import os
import sys
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "scripts"))

import email_auth  # noqa: E402
import email_send  # noqa: E402
import export_pdf  # noqa: E402
import providers  # noqa: E402
import store  # noqa: E402

EXAMPLE_HTML = ROOT.parent / "opendeed-report-artifact" / "examples" / "bellevue-1524059007.report.html"


class EmailShareTests(unittest.TestCase):
    def test_provider_inference_and_smtp_presets(self) -> None:
        self.assertEqual(providers.infer_provider("buyer@gmail.com"), "gmail")
        self.assertEqual(providers.infer_provider("user@qq.com"), "qq")
        self.assertEqual(providers.infer_provider("user@163.com"), "163")
        self.assertEqual(providers.infer_provider("user@icloud.com"), "icloud")
        self.assertEqual(providers.resolve_smtp("buyer@gmail.com")["host"], "smtp.gmail.com")
        self.assertEqual(providers.resolve_smtp("buyer@icloud.com")["security"], "starttls")
        self.assertIsNone(providers.infer_provider("buyer@mycustomdomain.io"))

    def test_setup_strips_gmail_spaces_and_logout(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            cfg_path = Path(tmp) / "config.json"
            prev = os.environ.get("OPENDEED_EMAIL_CONFIG")
            os.environ["OPENDEED_EMAIL_CONFIG"] = str(cfg_path)
            try:
                self.assertEqual(store.inspect_status(cfg_path, check_external=False)["tier"], 0)
                rc = email_auth.main(["setup", "--email", "buyer@gmail.com", "--password", "abcd efgh ijkl mnop", "--json"])
                self.assertEqual(rc, 0)
                loaded = store.load_config(cfg_path)
                self.assertEqual(loaded["password"], "abcdefghijklmnop")
                self.assertEqual(loaded["host"], "smtp.gmail.com")
                st = store.inspect_status(cfg_path, check_external=False)
                self.assertEqual(st["tier"], 1)
                self.assertEqual(st["status"], "ready")
                self.assertEqual(email_auth.main(["logout", "--json"]), 0)
                self.assertFalse(cfg_path.exists())
            finally:
                if prev is None:
                    os.environ.pop("OPENDEED_EMAIL_CONFIG", None)
                else:
                    os.environ["OPENDEED_EMAIL_CONFIG"] = prev

    def test_build_mime_and_mocked_smtp_send(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            cfg_path = Path(tmp) / "config.json"
            pdf_fp = Path(tmp) / "report.pdf"
            html_fp = Path(tmp) / "report.html"
            pdf_fp.write_bytes(b"%PDF-1.4 sample")
            html_fp.write_text("<html><body>hello</body></html>", encoding="utf-8")
            store.save_config({
                "mode": "smtp", "provider": "gmail", "email": "me@gmail.com",
                "from_name": "OpenDeed Research", "password": "secret",
                "host": "smtp.gmail.com", "port": 465, "security": "ssl",
            }, cfg_path)

            prev = os.environ.get("OPENDEED_EMAIL_CONFIG")
            os.environ["OPENDEED_EMAIL_CONFIG"] = str(cfg_path)
            captured = {}

            def fake_smtp(cfg, msg, recipients):
                captured["msg"] = msg
                captured["recipients"] = recipients

            try:
                args = argparse.Namespace(
                    to=["partner@example.com"], cc=["agent@example.com"],
                    subject="Bellevue Report", summary="Key finding: sold at 1.00x appraisal.",
                    summary_file=None, html=str(html_fp), pdf=str(pdf_fp), file=None,
                    auto_pdf=False, dry_run=False, json=True,
                )
                code, body = email_send.send_email_report(args, smtp_sender=fake_smtp)
                self.assertEqual(code, 0)
                self.assertEqual(body["status"], "sent")
                self.assertEqual(captured["recipients"], ["partner@example.com", "agent@example.com"])
                names = [p.get_filename() for p in captured["msg"].iter_attachments()]
                self.assertEqual(names, ["report.pdf", "report.html"])
            finally:
                if prev is None:
                    os.environ.pop("OPENDEED_EMAIL_CONFIG", None)
                else:
                    os.environ["OPENDEED_EMAIL_CONFIG"] = prev

    def test_real_export_html_to_pdf(self) -> None:
        if not export_pdf.find_browser() or not EXAMPLE_HTML.exists():
            self.skipTest("No local Chrome/Edge or example HTML")
        with tempfile.TemporaryDirectory() as tmp:
            out_pdf = Path(tmp) / "bellevue.pdf"
            res = export_pdf.export_html_to_pdf(EXAMPLE_HTML, out_pdf)
            self.assertEqual(res["status"], "ok")
            self.assertGreater(res["size_bytes"], 20_000)
            self.assertEqual(out_pdf.read_bytes()[:5], b"%PDF-")


if __name__ == "__main__":
    unittest.main()
