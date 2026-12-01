---
name: opendeed-email-share
description: Email an OpenDeed real estate research report (clean summary + auto-exported 16:9 PDF + self-contained HTML attachment) via CLI using Gmail, iCloud, Outlook, QQ/163 Mail, Fastmail, custom SMTP, `gog` Gmail OAuth CLI, or Resend. Use whenever the user asks to email or mail an OpenDeed report to themselves, family, a partner, or a client ("发邮件", "发到我邮箱", "发Gmail", "email this report", "send report by email").
---

# OpenDeed Email Report Delivery

Send verified OpenDeed real estate research reports from any terminal AI agent (Claude Code, Codex CLI, Cursor, Antigravity) using **Python 3.8+ standard library only**—zero `pip install`, zero Google Cloud Console OAuth setup required.

Every email delivers:
1. A clean **plain-text + plat-sheet HTML summary** (headline finding, key numbers, clickable `opendeed.org` & Assessor verification links).
2. An auto-exported **16:9 PDF** (one sheet per page, ready for mobile/print reading).
3. The self-contained **HTML report** (for opening in any browser with interactive sheet/reading views).

## Step 1: Preflight Credential Check (Always First)

Before asking the user for credentials or attempting to send, run:

```bash
python "<SKILL_ROOT>/scripts/email_auth.py" check --json
```

| Tier | `status` | Meaning | Next Action |
|---|---|---|---|
| **0** | `not_configured` | No local email config, `gog` CLI, or Resend env detected | Read [references/auth-setup.md](references/auth-setup.md) and guide the user through 60-second setup |
| **1** | `ready` | `smtp`, `gog` (Gmail OAuth), or `resend` is ready | Proceed to Step 3 |

Tell the user the detected mode (`smtp` / `gog` / `resend`) and `from_email` before sending. Credentials live exclusively in `~/.config/opendeed-email/config.json` (`0600`) and must never be committed to any repo.

## Step 2: 60-Second First-Time Setup (Only if Tier 0)

Follow [references/auth-setup.md](references/auth-setup.md) and pick the lowest-friction option for the user's mailbox:

- **Gmail / iCloud / QQ / 163 / Outlook / Fastmail / Yahoo (Recommended — 60 seconds, zero GCP console):**
  - Give the user their provider's direct App Password / 授权码 link (e.g. Gmail: `https://myaccount.google.com/apppasswords`).
  - Once they paste their email and App Password (or set `OPENDEED_EMAIL_PASSWORD`), run:
    ```bash
    python "<SKILL_ROOT>/scripts/email_auth.py" setup --email "<you@gmail.com>" --password "<app-password>" --verify --json
    ```
  - SMTP host, port, and SSL/STARTTLS are auto-inferred from the email domain. Never echo the password back in chat.
- **Already using `gog` (`gogcli`) for Gmail OAuth:** Zero setup needed—`check --json` auto-detects `gog auth list`.
- **Developer using Resend:** `email_auth.py setup --resend-key "<re_...>" --from "<verified@domain.com>" --json`.

## Step 3: Ensure Report HTML Exists

- If an `.html` report was already generated via `opendeed-report-artifact`, use that exact file path.
- If the conversation only has Markdown research results so far, run `opendeed-report-artifact` first to build `<slug>.html`.

## Step 4: Confirm Recipients (Safety Guardrail) & Send

- **Sending to the user's own email** (default when `--to` is omitted): safe to send directly.
- **Sending to someone else** (partner, family, agent, client): always show **To / CC, Subject, summary preview, and attachment filenames** and ask for confirmation before sending (unless the user explicitly provided the exact recipient and asked to send immediately in the same turn). You may run with `--dry-run` first to verify attachments and PDF export.

```bash
python "<SKILL_ROOT>/scripts/email_send.py" \
  --to "<recipient@example.com>" \
  --subject "OpenDeed Due Diligence: 4282 131st Pl SE, Bellevue (PIN 1524059007)" \
  --html "reports/<slug>.html" \
  --auto-pdf \
  --summary "<concise plain-language summary with verification links>" \
  --json
```

- Omit `--to` to email the user's own configured `from_email`.
- Pass `--pdf "reports/<slug>.pdf"` instead of `--auto-pdf` if a PDF was already exported.
- Keep the email summary factual and free of AI filler, emoji, tax-bill estimates, or forecasts.

## Files

| Path | Purpose |
|---|---|
| `scripts/email_auth.py` | Preflight `check`, 60-second `setup --verify`, `providers`, `logout` |
| `scripts/email_send.py` | Builds plain+HTML email + PDF/HTML attachments and sends via SMTP / `gog` / Resend |
| `scripts/export_pdf.py` | Zero-dependency headless Chrome/Edge HTML → 16:9 PDF exporter |
| `scripts/providers.py` | Built-in SMTP presets for Gmail, iCloud, Outlook, QQ, 163, Fastmail, Yahoo |
| `scripts/store.py` | Local credential store (`~/.config/opendeed-email/config.json`) + `gog`/Resend auto-detection |
| `references/auth-setup.md` | 60-second setup instructions for Gmail & all major email providers |
| `references/troubleshooting.md` | Fixing Gmail 2FA, QQ/163 authorization codes, Outlook OAuth, and browser detection |
