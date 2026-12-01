"""Local credential store and auto-detection for opendeed-email-share.

Credentials live strictly outside any git repo (~/.config/opendeed-email/config.json, 0600).
Also auto-detects `gog` (Gmail OAuth CLI) and `RESEND_API_KEY` when present.
"""
from __future__ import annotations

import json
import os
import shutil
import subprocess
from pathlib import Path


def default_config_path(home: Path | None = None) -> Path:
    override = os.environ.get("OPENDEED_EMAIL_CONFIG")
    if override:
        return Path(override)
    base = home or Path.home()
    return base / ".config" / "opendeed-email" / "config.json"


def load_config(config_path: Path | None = None) -> dict | None:
    p = config_path or default_config_path()
    if not p.exists():
        return None
    try:
        return json.loads(p.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError):
        return None


def save_config(data: dict, config_path: Path | None = None) -> Path:
    p = config_path or default_config_path()
    p.parent.mkdir(parents=True, exist_ok=True)
    p.write_text(json.dumps(data, indent=2) + "\n", encoding="utf-8")
    try:
        os.chmod(p, 0o600)
    except OSError:
        pass
    return p


def remove_config(config_path: Path | None = None) -> None:
    p = config_path or default_config_path()
    if p.exists():
        p.unlink()


def detect_gog_account() -> str | None:
    """Return authenticated Gmail address if `gog` CLI is installed and logged in."""
    gog = shutil.which("gog")
    if not gog:
        return None
    try:
        res = subprocess.run([gog, "auth", "list", "--json"], capture_output=True, text=True, timeout=5)
        if res.returncode != 0:
            return None
        parsed = json.loads(res.stdout or "[]")
        items = parsed if isinstance(parsed, list) else parsed.get("accounts", [])
        for it in items:
            if isinstance(it, str) and "@" in it:
                return it
            if isinstance(it, dict) and it.get("email"):
                return it["email"]
    except (OSError, subprocess.SubprocessError, json.JSONDecodeError):
        return None
    return None


def inspect_status(config_path: Path | None = None, *, check_external: bool = True) -> dict:
    p = config_path or default_config_path()
    cfg = load_config(p)
    if cfg and cfg.get("mode") == "smtp" and cfg.get("email") and cfg.get("password") and cfg.get("host"):
        return {
            "tier": 1,
            "status": "ready",
            "mode": "smtp",
            "provider": cfg.get("provider", "custom"),
            "from_email": cfg["email"],
            "host": cfg["host"],
            "port": cfg.get("port", 465),
            "config_path": str(p),
        }
    if cfg and cfg.get("mode") == "resend" and cfg.get("api_key") and cfg.get("from_email"):
        return {
            "tier": 1,
            "status": "ready",
            "mode": "resend",
            "from_email": cfg["from_email"],
            "config_path": str(p),
        }
    if check_external:
        gog_email = detect_gog_account()
        if gog_email:
            return {
                "tier": 1,
                "status": "ready",
                "mode": "gog",
                "from_email": gog_email,
                "config_path": "gog CLI (auto-detected)",
            }
        if os.environ.get("RESEND_API_KEY") and os.environ.get("OPENDEED_EMAIL_FROM"):
            return {
                "tier": 1,
                "status": "ready",
                "mode": "resend",
                "from_email": os.environ["OPENDEED_EMAIL_FROM"],
                "config_path": "env:RESEND_API_KEY",
            }
    return {
        "tier": 0,
        "status": "not_configured",
        "config_path": str(p),
        "next_step": "Run `email_auth.py setup --email <you@gmail.com> --password <app-password>` (see references/auth-setup.md).",
    }
