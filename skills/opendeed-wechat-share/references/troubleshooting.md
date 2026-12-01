# Troubleshooting

## 1. `"status": "needs_rebind"` when sending

WeChat's iLink `context_token` is tied to your latest conversation turn with the ClawBot window and can expire after inactivity.

**Fix:**
1. Run `node "<SKILL_ROOT>/scripts/wechat-auth.mjs" bind --json`.
2. Send any short message (e.g. `hi`) in your WeChat ClawBot chat.
3. Re-run `wechat-send.mjs`.

## 2. `"No local Chrome/Edge/Chromium found"` during `--auto-pdf`

`export-pdf.mjs` uses your locally installed Chrome, Edge, or Chromium in headless mode (zero npm/Playwright install required).

**Fix:**
- Install Google Chrome or Microsoft Edge, OR
- Point `OPENDEED_BROWSER` to your browser binary:
  ```bash
  # PowerShell
  $env:OPENDEED_BROWSER="C:\Path\To\chrome.exe"
  # macOS / Linux
  export OPENDEED_BROWSER="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
  ```
- If you want to skip PDF export and send only the `.html` file, omit `--auto-pdf`.

## 3. QR code expired before confirmation

iLink login QR codes expire after a few minutes. Re-run:

```bash
node "<SKILL_ROOT>/scripts/wechat-auth.mjs" login --open --json
```

## 4. Two agents competing on the same ClawBot

Each ClawBot token supports one active `getupdates` long-poll consumer at a time. If you are simultaneously running a live `claude-wechat` daemon on the same account, pause it briefly while running `wechat-auth.mjs bind` (sending via `wechat-send.mjs` does not conflict with long-polling).
