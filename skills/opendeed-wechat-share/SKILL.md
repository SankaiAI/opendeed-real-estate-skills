---
name: opendeed-wechat-share
description: Send an OpenDeed real estate research report (auto-exported 16:9 PDF + self-contained HTML + concise summary) directly to the user's dedicated WeChat ClawBot chat window via the official WeChat iLink Bot API, and optionally run a two-way bridge so the user can operate local Claude Code / Codex from WeChat. Use whenever the user asks to send/push a report to WeChat ("发到微信", "推送到微信", "share to WeChat"), or asks how to chat with local AI from WeChat / fix "Unable to connect to OpenClaw" ("微信双向对话", "在微信里操作").
---

# OpenDeed WeChat Report Delivery

Deliver verified OpenDeed real estate research reports directly to the user's dedicated **WeChat ClawBot** chat window—zero server, zero webhook, zero third-party npm packages (Node.js ≥ 18 built-in modules only).

Every delivery sends three items in order:
1. A concise **text summary** (key conclusion + direct `opendeed.org` / official Assessor verification links).
2. An auto-exported **16:9 PDF** (one sheet per page, ideal for immediate reading inside mobile WeChat).
3. The self-contained **HTML report** (for opening in a browser with interactive sheet/reading views).

## Prerequisites

- **Node.js ≥ 18** (uses built-in `node:crypto` and `fetch`; zero `npm install`).
- **Local Chrome / Edge / Chromium** for automatic HTML → PDF export (can override via `OPENDEED_BROWSER`).
- **WeChat** with ClawBot support on the user's phone (first-time setup requires 1 QR scan + 1 message in the ClawBot chat).
- Works identically across **Claude Code, Codex CLI, Cursor, and Antigravity**. If the user has already logged in via `claude-wechat` (`~/.claude/channels/wechat/account.json`), this skill automatically detects and reuses those credentials.

## Step 1: Preflight Credential Check (Always First)

Before doing anything else, check local auth status:

```bash
node "<SKILL_ROOT>/scripts/wechat-auth.mjs" check --json
```

| Tier | `status` | Meaning | Next Action |
|---|---|---|---|
| **0** | `not_logged_in` | No WeChat ClawBot token saved locally | Read [references/auth-setup.md](references/auth-setup.md) and run `login` → `bind` |
| **1** | `logged_in_unbound` | QR login complete, but no chat `context_token` yet | Run `bind` and ask the user to send 1 message (e.g. `"hi"`) in WeChat ClawBot |
| **2** | `ready` | Token + chat binding active | Proceed directly to Step 3 |

Always tell the user the detected status before taking action. Never store credentials inside any project repository—credentials live exclusively in `~/.config/opendeed-wechat/account.json` (`0600`).

## Step 2: First-Time WeChat Authorization (Only if Tier 0 or 1)

Follow [references/auth-setup.md](references/auth-setup.md):

1. **QR Login (Tier 0 → Tier 1)**:
   ```bash
   node "<SKILL_ROOT>/scripts/wechat-auth.mjs" login --open --json
   ```
   - Prints the WeChat ClawBot QR URL (and opens it in the browser via `--open`).
   - Ask the user to scan with phone WeChat and tap **Confirm**.
   - Once confirmed, `bot_token` is saved to `~/.config/opendeed-wechat/account.json`.

2. **Bind Dedicated Chat Window (Tier 1 → Tier 2)**:
   ```bash
   node "<SKILL_ROOT>/scripts/wechat-auth.mjs" bind --json
   ```
   - Ask the user to open their **WeChat ClawBot** chat window and send any short message (e.g. `hi` or `绑定`).
   - The script captures `to_user_id` + `context_token` via `ilink/bot/getupdates`, saves them locally, and echoes a confirmation message in WeChat.

## Step 3: Ensure Report HTML Exists

- If the user has already generated an `.html` report via `opendeed-report-artifact`, use that exact file path.
- If the conversation only has Markdown research results so far, run the `opendeed-report-artifact` workflow first to build `<slug>.html` before sending.

## Step 4: Send Summary + Auto-Exported PDF + HTML

Write a brief, plain-language summary (3–5 lines: headline finding, key numbers with units/period, and clickable `opendeed_url` / `official_assessor_url`—no AI filler, no emoji, no tax-bill estimates), then run:

```bash
node "<SKILL_ROOT>/scripts/wechat-send.mjs" \
  --html "reports/<slug>.html" \
  --auto-pdf \
  --summary "<concise summary>" \
  --json
```

- `--auto-pdf` automatically converts `<slug>.html` into a 16:9 one-sheet-per-page `<slug>.pdf` using local headless Chrome/Edge (`export-pdf.mjs`) and sends **both** the PDF and the HTML file.
- If the user already exported a custom PDF, pass `--pdf "reports/<slug>.pdf"` instead of `--auto-pdf`.
- If `wechat-send.mjs` returns `"status": "needs_rebind"`, WeChat's `context_token` has expired: run `wechat-auth.mjs bind --json`, ask the user to send one message in their WeChat ClawBot chat, and retry `wechat-send.mjs`.
- **Post-delivery handoff (1 sentence):** After a one-shot send succeeds, remind the user that one-shot delivery exits immediately (so WeChat displays offline/`Unable to connect to OpenClaw` when idle), and that they can ask to start the two-way WeChat bridge if they want to reply or send new research requests directly from phone WeChat.

## Step 5 (Optional): Two-Way Chat Mode (Operate Local AI from WeChat)

When the user asks to chat with Claude Code / Codex directly from WeChat, or asks why WeChat shows `Unable to connect to OpenClaw`:

1. Read [references/wechat-chat-guide.md](references/wechat-chat-guide.md).
2. Confirm Tier 2 (`ready`) via `wechat-auth.mjs check --json`.
3. Give the user the exact launch command (or start it as a background terminal process if requested):
   ```bash
   node "<SKILL_ROOT>/scripts/wechat-bridge.mjs" --agent claude --cwd "<project-dir>" -- --permission-mode acceptEdits
   # Or for Codex CLI:
   node "<SKILL_ROOT>/scripts/wechat-bridge.mjs" --agent codex --cwd "<project-dir>"
   ```
4. Tell the user the key WeChat commands: send text or **voice** messages directly, `/status` to check health/workspace, `/new` to reset the conversation, and `Ctrl+C` in the terminal to disconnect.

## Safety & Privacy Guardrails

- **Dedicated personal chat only**: This skill delivers exclusively to the user's own bound ClawBot chat window—never scrapes contacts, never broadcasts to arbitrary groups.
- **Never leak secrets**: Never print `bot_token` or `context_token` in chat responses or commit `~/.config/opendeed-wechat/account.json`.
- **Same data discipline**: The WeChat text summary obeys all OpenDeed guardrails (no fabricated zeros, no tax-bill estimates, no "cap rate" for gross rent yield, always include verification links).

## Files

| Path | Purpose |
|---|---|
| `scripts/wechat-auth.mjs` | Preflight `check`, QR `login`, chat `bind`, and `logout` |
| `scripts/export-pdf.mjs` | Zero-dependency headless Chrome/Edge HTML → 16:9 PDF exporter |
| `scripts/wechat-send.mjs` | Uploads encrypted PDF/HTML to WeChat CDN and sends summary + files |
| `scripts/wechat-bridge.mjs` | Optional two-way long-poll daemon forwarding WeChat messages to local Claude Code / Codex |
| `scripts/agent-runner.mjs` | Subprocess runner for `claude -p` / `codex exec` + message chunking |
| `scripts/ilink-api.mjs` | Official WeChat iLink Bot HTTP API + AES-128-ECB CDN upload |
| `scripts/store.mjs` | Local credential store (`~/.config/opendeed-wechat/account.json`) |
| `references/auth-setup.md` | First-time WeChat ClawBot authorization walkthrough |
| `references/wechat-chat-guide.md` | How to operate local Claude Code / Codex from phone WeChat (commands, voice, permissions) |
| `references/troubleshooting.md` | Common errors (`needs_rebind`, browser detection, QR expiry) |
