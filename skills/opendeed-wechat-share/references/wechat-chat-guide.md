# Operating Your Local AI from WeChat (Two-Way Bridge Guide)

By default, `wechat-send.mjs` is a **one-shot push** (it sends the report and exits, so WeChat shows `Unable to connect to OpenClaw` when idle). To chat directly with your local Claude Code or Codex from phone WeChat—and have it run OpenDeed MCP tools, generate reports, and send PDF+HTML back into the same chat—start the bridge daemon.

## 1. Start the Bridge on Your Computer

Run one command in a terminal inside your working folder (leave the terminal open while you want WeChat online):

**Claude Code (recommended for full OpenDeed MCP + Skills):**
```bash
node "<SKILL_ROOT>/scripts/wechat-bridge.mjs" --agent claude --cwd "<your-project-dir>" -- --permission-mode acceptEdits
```

**OpenAI Codex CLI:**
```bash
node "<SKILL_ROOT>/scripts/wechat-bridge.mjs" --agent codex --cwd "<your-project-dir>"
```

- Pass `--no-ack` if you do not want the immediate `"Received. Running claude..."` acknowledgment message.
- Press `Ctrl+C` in the terminal at any time to disconnect; WeChat immediately goes offline.
- Requires Tier 2 (`ready`) auth first—run `wechat-auth.mjs check --json` if you have not logged in yet.

## 2. How to Operate from Phone WeChat

Open your **WeixinClawBot** chat window and send text, quoted replies, or **voice messages** (WeChat automatically transcribes voice to text):

### Built-in commands (handled instantly without calling the LLM)
- `/status` — Shows whether the bridge is online, which agent (`claude` / `codex`) is active, the workspace folder, and whether a multi-turn session is active.
- `/new` (or `/reset`) — Clears the conversation session so your next message starts fresh.

### Example prompts from phone WeChat
- **Audit a listing on the go:** Paste a Zillow or Redfin URL and say *"Audit this home, pull same-type comps, and send me the PDF + HTML report."*
- **Follow-up in the same thread:** *"Re-run the comparison assuming an asking price of $2,800,000 and resend the PDF."* (Multi-turn context is preserved automatically via `--continue` / `resume --last`.)
- **Market comparison:** *"Compare Bellevue vs. Kirkland on schools, income, and FHFA HPI, then send the report to WeChat."*
- **Resend a previous file:** *"Resend the Bellevue due-diligence report PDF and HTML."*

## 3. Permissions, Limits & Security

- **Owner-only lock:** The bridge checks `msg.from_user_id === account.to_user_id` and silently ignores any message from any other sender.
- **File creation in non-interactive mode:** When forwarding to Claude Code (`claude -p`), passing `-- --permission-mode acceptEdits` allows Claude to write `report.json`, `.html`, and `.pdf` in `--cwd` without blocking on an interactive terminal prompt. If you prefer read-only Q&A from WeChat, omit `-- --permission-mode acceptEdits`.
- **Sequential queue:** Messages are processed one at a time in order so multi-turn context never collides.
- **Computer must stay awake:** Closing the terminal or sleeping the computer stops the long-poll and sets WeChat offline until you restart the command.
