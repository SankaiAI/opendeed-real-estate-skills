# First-Time WeChat Authorization Setup

This skill connects directly to Tencent's official **WeChat iLink Bot API (`https://ilinkai.weixin.qq.com`)**—the same protocol used by `@tencent-weixin/openclaw-weixin` and `claude-code-wechat`. No server, no public webhook, and no WeCom enterprise account is required.

## Credential Storage

Credentials are stored locally at:
- `~/.config/opendeed-wechat/account.json` (file mode `0600`)

If you previously ran `claude-wechat setup`, the skill automatically detects `~/.claude/channels/wechat/account.json` so you do not need to scan a second QR code.

## Step 1: Check Current Status

```bash
node "<SKILL_ROOT>/scripts/wechat-auth.mjs" check --json
```

- `tier: 2` (`ready`) → Already authorized. Skip straight to sending.
- `tier: 1` (`logged_in_unbound`) → Skip to Step 3.
- `tier: 0` (`not_logged_in`) → Start at Step 2.

## Step 2: Scan the WeChat ClawBot QR Code

```bash
node "<SKILL_ROOT>/scripts/wechat-auth.mjs" login --open --json
```

1. Your browser opens the official WeChat ClawBot authorization QR page (the URL is also printed to stderr in case you want to open it manually).
2. Open **WeChat** on your phone → **Scan** → tap **Confirm**.
3. Wait for the command to exit with `"status": "logged_in_unbound"`.

## Step 3: Bind Your Dedicated ClawBot Chat Window

WeChat's iLink protocol requires a `context_token` from an incoming user message before the bot can push files into the chat:

```bash
node "<SKILL_ROOT>/scripts/wechat-auth.mjs" bind --json
```

1. In WeChat, open the newly added **ClawBot** chat window.
2. Send any short message (for example `hi` or `绑定`).
3. Within a few seconds, the CLI captures your `to_user_id` + `context_token`, saves them to `~/.config/opendeed-wechat/account.json`, and sends a confirmation message back into WeChat.

You are now at `tier: 2` (`ready`). Subsequent reports send in one command with no extra steps.

## Reset / Logout

To revoke local credentials on this machine:

```bash
node "<SKILL_ROOT>/scripts/wechat-auth.mjs" logout --json
```
