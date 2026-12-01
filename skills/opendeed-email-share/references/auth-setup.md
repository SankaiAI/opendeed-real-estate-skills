# Email Authorization Setup (60-Second Guide)

Credentials are saved locally at `~/.config/opendeed-email/config.json` (`0600`), never inside any project repository.

## Option A: Gmail (Fastest — 60 Seconds, No Google Cloud Console)

1. Make sure **2-Step Verification** is turned on in your Google Account.
2. Open [https://myaccount.google.com/apppasswords](https://myaccount.google.com/apppasswords).
3. Enter an app name (e.g. `OpenDeed CLI`) and click **Create** to get a 16-character App Password.
4. Run setup (spaces in the 16-character code are stripped automatically):
   ```bash
   python "<SKILL_ROOT>/scripts/email_auth.py" setup \
     --email "you@gmail.com" \
     --password "xxxx xxxx xxxx xxxx" \
     --verify --json
   ```

## Option B: QQ Mail / 163 Mail / iCloud / Fastmail / Outlook / Custom SMTP

SMTP host, port, and TLS mode are auto-detected from your email domain:

| Provider | Where to get the SMTP password / 授权码 |
|---|---|
| **QQ / Foxmail** | 网页版 QQ 邮箱 → 设置 → 账户 → 开启 POP3/IMAP/SMTP → 生成 **16 位授权码**（不是 QQ 登录密码） |
| **163 / 126** | 网页版网易邮箱 → 设置 → POP3/SMTP/IMAP → 开启 SMTP → 获取 **授权码** |
| **iCloud** | [account.apple.com](https://account.apple.com/account/manage) → Sign-In and Security → App-Specific Passwords |
| **Fastmail** | Settings → Privacy & Security → Integrations → App Passwords (SMTP) |
| **Outlook / Hotmail** | Microsoft Account Security → App Passwords (if Basic Auth is disabled on your tenant, use Option C or D) |
| **Custom domain** | Pass `--host smtp.yourdomain.com --port 465 --security ssl` (or `--port 587 --security starttls`) |

```bash
python "<SKILL_ROOT>/scripts/email_auth.py" setup --email "<you@provider.com>" --password "<app-password>" --verify --json
```

## Option C: Already Using `gog` (`gogcli`) for Gmail OAuth

If you already installed and authenticated [`gog`](https://github.com/steipete/gogcli) (`gog auth add you@gmail.com`), **no setup is needed**. `email_auth.py check --json` automatically detects `gog` and `email_send.py` sends via `gog gmail send`.

## Option D: Resend API (Developers)

```bash
python "<SKILL_ROOT>/scripts/email_auth.py" setup --resend-key "re_xxxx" --from "reports@yourdomain.com" --json
```

## Reset / Logout

```bash
python "<SKILL_ROOT>/scripts/email_auth.py" logout --json
```
