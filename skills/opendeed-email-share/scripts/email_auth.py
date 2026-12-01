#!/usr/bin/env python3
"""Email credential & preflight CLI for opendeed-email-share (stdlib only).

Subcommands:
  check [--json]
  providers [--json]
  setup --email <addr> --password <app-pass> [--provider gmail|icloud|outlook|qq|163|...] [--verify] [--json]
  setup --resend-key <key> --from <addr> [--json]
  logout [--json]
"""
from __future__ import annotations

import argparse
import getpass
import json
import os
import smtplib
import ssl
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))

from providers import PROVIDERS, resolve_smtp  # noqa: E402
from store import default_config_path, inspect_status, remove_config, save_config  # noqa: E402


def verify_smtp_login(cfg: dict) -> None:
    ctx = ssl.create_default_context()
    host, port = cfg["host"], int(cfg["port"])
    if cfg.get("security") == "starttls":
        with smtplib.SMTP(host, port, timeout=15) as s:
            s.starttls(context=ctx)
            s.login(cfg["email"], cfg["password"])
    else:
        with smtplib.SMTP_SSL(host, port, timeout=15, context=ctx) as s:
            s.login(cfg["email"], cfg["password"])


def emit(obj: dict, as_json: bool) -> None:
    if as_json:
        print(json.dumps(obj, ensure_ascii=False, indent=2))
    else:
        for k, v in obj.items():
            print(f"{k}: {v}")


def cmd_setup(args: argparse.Namespace) -> int:
    if args.resend_key:
        if not args.from_email:
            emit({"status": "error", "message": "--from is required with --resend-key"}, args.json)
            return 2
        saved = save_config({"mode": "resend", "api_key": args.resend_key.strip(), "from_email": args.from_email.strip()})
        emit({"status": "ready", "mode": "resend", "from_email": args.from_email.strip(), "config_path": str(saved)}, args.json)
        return 0

    email = (args.email or "").strip()
    password = args.password or os.environ.get("OPENDEED_EMAIL_PASSWORD") or ""
    if not email:
        emit({"status": "error", "message": "--email is required"}, args.json)
        return 2
    if not password and sys.stdin.isatty():
        password = getpass.getpass("App Password / SMTP authorization code: ")
    password = password.replace(" ", "").strip()  # Gmail App Passwords are often copied with spaces
    if not password:
        emit({"status": "error", "message": "Provide --password or set OPENDEED_EMAIL_PASSWORD"}, args.json)
        return 2

    smtp = resolve_smtp(email, args.provider, args.host, args.port, args.security)
    if not smtp["host"]:
        emit({"status": "error", "message": "Unknown email domain; pass --host, --port, and --security."}, args.json)
        return 2

    cfg = {
        "mode": "smtp",
        "email": email,
        "from_name": args.from_name or "OpenDeed Research",
        "password": password,
        **smtp,
    }
    if args.verify:
        try:
            verify_smtp_login(cfg)
        except Exception as exc:
            emit({"status": "auth_failed", "provider": smtp["provider"], "host": smtp["host"], "message": str(exc)}, args.json)
            return 1

    saved = save_config(cfg)
    emit({
        "status": "ready",
        "mode": "smtp",
        "provider": smtp["provider"],
        "from_email": email,
        "host": smtp["host"],
        "port": smtp["port"],
        "verified": bool(args.verify),
        "config_path": str(saved),
    }, args.json)
    return 0


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = ap.add_subparsers(dest="cmd")

    p_chk = sub.add_parser("check")
    p_chk.add_argument("--json", action="store_true")

    p_prov = sub.add_parser("providers")
    p_prov.add_argument("--json", action="store_true")

    p_set = sub.add_parser("setup")
    p_set.add_argument("--email")
    p_set.add_argument("--password")
    p_set.add_argument("--from-name", default="OpenDeed Research")
    p_set.add_argument("--provider")
    p_set.add_argument("--host")
    p_set.add_argument("--port", type=int)
    p_set.add_argument("--security", choices=["ssl", "starttls"])
    p_set.add_argument("--verify", action="store_true")
    p_set.add_argument("--resend-key")
    p_set.add_argument("--from", dest="from_email")
    p_set.add_argument("--json", action="store_true")

    p_out = sub.add_parser("logout")
    p_out.add_argument("--json", action="store_true")

    args = ap.parse_args(argv)
    if args.cmd in (None, "check"):
        st = inspect_status()
        emit(st, getattr(args, "json", False))
        return 0 if st["status"] == "ready" else 1
    if args.cmd == "providers":
        emit({"providers": {k: {"name": v["name"], "host": v["host"], "port": v["port"], "help_url": v["help_url"]}
                            for k, v in PROVIDERS.items()}}, args.json)
        return 0
    if args.cmd == "setup":
        return cmd_setup(args)
    if args.cmd == "logout":
        remove_config()
        emit({"status": "logged_out", "config_path": str(default_config_path())}, args.json)
        return 0
    return 2


if __name__ == "__main__":
    sys.exit(main())
