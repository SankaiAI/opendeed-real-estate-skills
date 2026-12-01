"""Built-in SMTP provider presets and domain auto-detection (stdlib only)."""
from __future__ import annotations

PROVIDERS: dict[str, dict] = {
    "gmail": {
        "name": "Gmail / Google Workspace",
        "host": "smtp.gmail.com",
        "port": 465,
        "security": "ssl",
        "domains": ("gmail.com", "googlemail.com"),
        "help_url": "https://myaccount.google.com/apppasswords",
        "credential_hint": "16-character Google App Password (requires 2-Step Verification enabled).",
    },
    "icloud": {
        "name": "iCloud Mail",
        "host": "smtp.mail.me.com",
        "port": 587,
        "security": "starttls",
        "domains": ("icloud.com", "me.com", "mac.com"),
        "help_url": "https://account.apple.com/account/manage",
        "credential_hint": "Apple App-Specific Password from account.apple.com -> Sign-In and Security.",
    },
    "outlook": {
        "name": "Outlook / Hotmail / Live",
        "host": "smtp-mail.outlook.com",
        "port": 587,
        "security": "starttls",
        "domains": ("outlook.com", "hotmail.com", "live.com", "msn.com"),
        "help_url": "https://account.live.com/proofs/manage/additional",
        "credential_hint": "Microsoft App Password (or OAuth via SMTP/Resend if Basic Auth is disabled).",
    },
    "qq": {
        "name": "QQ Mail",
        "host": "smtp.qq.com",
        "port": 465,
        "security": "ssl",
        "domains": ("qq.com", "foxmail.com"),
        "help_url": "https://mail.qq.com",
        "credential_hint": "QQ Mail SMTP authorization code (设置 -> 账户 -> POP3/IMAP/SMTP -> 生成授权码).",
    },
    "163": {
        "name": "NetEase 163 / 126 Mail",
        "host": "smtp.163.com",
        "port": 465,
        "security": "ssl",
        "domains": ("163.com", "126.com"),
        "help_url": "https://mail.163.com",
        "credential_hint": "163 Mail SMTP authorization code (设置 -> POP3/SMTP/IMAP -> 开启 SMTP 获取授权码).",
    },
    "fastmail": {
        "name": "Fastmail",
        "host": "smtp.fastmail.com",
        "port": 465,
        "security": "ssl",
        "domains": ("fastmail.com", "fastmail.fm"),
        "help_url": "https://app.fastmail.com/settings/security/apps",
        "credential_hint": "Fastmail App Password with SMTP access.",
    },
    "yahoo": {
        "name": "Yahoo Mail",
        "host": "smtp.mail.yahoo.com",
        "port": 465,
        "security": "ssl",
        "domains": ("yahoo.com",),
        "help_url": "https://login.yahoo.com/account/security",
        "credential_hint": "Yahoo App Password from Account Security.",
    },
}


def infer_provider(email: str) -> str | None:
    if "@" not in (email or ""):
        return None
    domain = email.rsplit("@", 1)[1].strip().lower()
    for key, spec in PROVIDERS.items():
        if domain in spec["domains"]:
            return key
    return None


def resolve_smtp(email: str, provider: str | None = None, host: str | None = None,
                 port: int | None = None, security: str | None = None) -> dict:
    key = (provider or infer_provider(email) or "custom").lower()
    preset = PROVIDERS.get(key, {})
    return {
        "provider": key,
        "host": host or preset.get("host", ""),
        "port": int(port or preset.get("port", 465)),
        "security": (security or preset.get("security", "ssl")).lower(),
    }
