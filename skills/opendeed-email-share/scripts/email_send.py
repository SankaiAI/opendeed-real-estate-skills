#!/usr/bin/env python3
"""Send an OpenDeed report (plain+HTML summary + auto-exported 16:9 PDF + HTML attachment) via CLI.

Supports SMTP (Gmail/iCloud/Outlook/QQ/163/Fastmail/Custom), auto-detected `gog` Gmail CLI,
and Resend HTTP API. Zero external dependencies (Python 3.8+ stdlib only).
"""
from __future__ import annotations

import argparse
import base64
import html
import json
import mimetypes
import os
import shutil
import smtplib
import ssl
import subprocess
import sys
import urllib.request
from email.message import EmailMessage
from email.utils import formataddr
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))

from export_pdf import export_html_to_pdf  # noqa: E402
from store import inspect_status, load_config  # noqa: E402


def render_html_body(subject: str, summary: str) -> str:
    paras = "".join(f"<p style='margin:0 0 12px'>{html.escape(line)}</p>"
                    for line in summary.splitlines() if line.strip())
    return (
        "<!doctype html><html><body style=\"margin:0;padding:24px;background:#F4F5F2;"
        "font-family:Georgia,'Source Han Serif SC',serif;color:#22262A;line-height:1.6\">"
        "<div style=\"max-width:640px;margin:0 auto;padding:28px 32px;background:#FFFFFF;"
        "border-top:2px solid #22262A;border-bottom:1px solid #C6CAC3\">"
        f"<h2 style=\"margin:0 0 16px;font-size:22px;font-weight:600\">{html.escape(subject)}</h2>"
        f"<div style=\"font-family:'Segoe UI','PingFang SC',sans-serif;font-size:15px;color:#22262A\">{paras}</div>"
        "<p style=\"margin:20px 0 0;padding-top:12px;border-top:1px solid #C6CAC3;"
        "font-family:'Segoe UI','PingFang SC',sans-serif;font-size:12px;color:#868C91\">"
        "Attachments: open the PDF for quick mobile/print reading, or the HTML file in any browser for interactive sheet view. "
        "Source: OpenDeed public records (https://opendeed.org).</p></div></body></html>"
    )


def build_mime_message(*, from_email: str, from_name: str, to_addrs: list[str], cc_addrs: list[str],
                       subject: str, summary: str, attachments: list[Path]) -> EmailMessage:
    msg = EmailMessage()
    msg["From"] = formataddr((from_name, from_email)) if from_name else from_email
    msg["To"] = ", ".join(to_addrs)
    if cc_addrs:
        msg["Cc"] = ", ".join(cc_addrs)
    msg["Subject"] = subject
    msg.set_content(summary + "\n\n--\nOpenDeed public records (https://opendeed.org)\n")
    msg.add_alternative(render_html_body(subject, summary), subtype="html")
    for fp in attachments:
        ctype, _ = mimetypes.guess_type(fp.name)
        maintype, subtype = (ctype or "application/octet-stream").split("/", 1)
        msg.add_attachment(fp.read_bytes(), maintype=maintype, subtype=subtype, filename=fp.name)
    return msg


def deliver_smtp(cfg: dict, msg: EmailMessage, recipients: list[str]) -> None:
    ctx = ssl.create_default_context()
    host, port = cfg["host"], int(cfg["port"])
    if cfg.get("security") == "starttls":
        with smtplib.SMTP(host, port, timeout=30) as s:
            s.starttls(context=ctx)
            s.login(cfg["email"], cfg["password"])
            s.send_message(msg, to_addrs=recipients)
    else:
        with smtplib.SMTP_SSL(host, port, timeout=30, context=ctx) as s:
            s.login(cfg["email"], cfg["password"])
            s.send_message(msg, to_addrs=recipients)


def deliver_gog(to_addrs: list[str], cc_addrs: list[str], subject: str, summary: str, attachments: list[Path]) -> None:
    gog = shutil.which("gog")
    if not gog:
        raise RuntimeError("`gog` binary not found in PATH")
    cmd = [gog, "gmail", "send", "--to", ",".join(to_addrs), "--subject", subject, "--body", summary]
    if cc_addrs:
        cmd.extend(["--cc", ",".join(cc_addrs)])
    for fp in attachments:
        cmd.extend(["--attach", str(fp)])
    subprocess.run(cmd, check=True, capture_output=True, text=True, timeout=60)


def deliver_resend(api_key: str, from_email: str, to_addrs: list[str], cc_addrs: list[str],
                   subject: str, summary: str, attachments: list[Path]) -> dict:
    payload = {
        "from": from_email,
        "to": to_addrs,
        **({"cc": cc_addrs} if cc_addrs else {}),
        "subject": subject,
        "text": summary,
        "html": render_html_body(subject, summary),
        "attachments": [{"filename": fp.name, "content": base64.b64encode(fp.read_bytes()).decode("ascii")}
                        for fp in attachments],
    }
    req = urllib.request.Request(
        "https://api.resend.com/emails",
        data=json.dumps(payload).encode("utf-8"),
        headers={"Authorization": f"Bearer {api_key}", "Content-Type": "application/json"},
        method="POST",
    )
    with urllib.request.urlopen(req, timeout=30) as resp:
        return json.loads(resp.read().decode("utf-8"))


def send_email_report(args: argparse.Namespace, *, smtp_sender=deliver_smtp) -> tuple[int, dict]:
    st = inspect_status()
    if st["status"] != "ready":
        return 1, st
    summary = Path(args.summary_file).read_text(encoding="utf-8").strip() if args.summary_file else (args.summary or "").strip()
    if not summary:
        return 2, {"status": "error", "message": "Provide --summary or --summary-file"}

    to_addrs = [a.strip() for raw in (args.to or []) for a in raw.split(",") if a.strip()] or [st["from_email"]]
    cc_addrs = [a.strip() for raw in (args.cc or []) for a in raw.split(",") if a.strip()]

    pdf_path = Path(args.pdf).resolve() if args.pdf else None
    exported_pdf = None
    if not pdf_path and args.html and args.auto_pdf:
        exp = export_html_to_pdf(args.html)
        pdf_path = Path(exp["pdf_path"])
        exported_pdf = str(pdf_path)

    attachments: list[Path] = []
    if pdf_path:
        attachments.append(pdf_path)
    if args.html:
        attachments.append(Path(args.html).resolve())
    for extra in args.file or []:
        attachments.append(Path(extra).resolve())
    for fp in attachments:
        if not fp.exists():
            return 1, {"status": "error", "message": f"Attachment not found: {fp}"}

    preview = {
        "status": "dry_run" if args.dry_run else "sent",
        "mode": st["mode"],
        "from": st["from_email"],
        "to": to_addrs,
        "cc": cc_addrs,
        "subject": args.subject,
        "attachments": [{"name": fp.name, "size_bytes": fp.stat().st_size} for fp in attachments],
        **({"exported_pdf": exported_pdf} if exported_pdf else {}),
    }
    if args.dry_run:
        return 0, preview

    cfg = load_config() or {}
    if st["mode"] == "smtp":
        msg = build_mime_message(
            from_email=cfg["email"], from_name=cfg.get("from_name", "OpenDeed Research"),
            to_addrs=to_addrs, cc_addrs=cc_addrs, subject=args.subject, summary=summary, attachments=attachments,
        )
        smtp_sender(cfg, msg, to_addrs + cc_addrs)
    elif st["mode"] == "gog":
        deliver_gog(to_addrs, cc_addrs, args.subject, summary, attachments)
    elif st["mode"] == "resend":
        api_key = cfg.get("api_key") or os.environ.get("RESEND_API_KEY", "")
        deliver_resend(api_key, st["from_email"], to_addrs, cc_addrs, args.subject, summary, attachments)
    return 0, preview


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--to", action="append", help="Recipient email(s); defaults to your own configured email")
    ap.add_argument("--cc", action="append", help="Optional CC email(s)")
    ap.add_argument("--subject", required=True)
    ap.add_argument("--summary", default="")
    ap.add_argument("--summary-file")
    ap.add_argument("--html")
    ap.add_argument("--pdf")
    ap.add_argument("--file", action="append")
    ap.add_argument("--auto-pdf", action="store_true")
    ap.add_argument("--dry-run", action="store_true")
    ap.add_argument("--json", action="store_true")
    args = ap.parse_args(argv)
    try:
        code, body = send_email_report(args)
    except Exception as exc:
        code, body = 1, {"status": "error", "message": str(exc)}
    print(json.dumps(body, ensure_ascii=False, indent=2))
    return code


if __name__ == "__main__":
    sys.exit(main())
