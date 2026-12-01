# Troubleshooting

## 1. Gmail returns `535 5.7.8 Username and Password not accepted`
- You must use a **16-character Google App Password**, not your normal Gmail login password.
- App Passwords require **2-Step Verification** enabled at [myaccount.google.com/security](https://myaccount.google.com/security), then generate one at [myaccount.google.com/apppasswords](https://myaccount.google.com/apppasswords).
- Google Workspace accounts whose admin disabled App Passwords can use **`gog` Gmail OAuth CLI** or **Resend** instead.

## 2. QQ Mail / 163 Mail returns `535 Login Fail`
- QQ and 163 require the **SMTP 授权码 (authorization code)** generated in webmail settings, never your regular email login password.

## 3. Outlook / Microsoft 365 returns `535 5.7.139 Authentication unsuccessful`
- Microsoft has deprecated basic SMTP auth on many personal/enterprise tenants. Use Gmail App Password, Fastmail, or Resend instead.

## 4. `"No local Chrome/Edge/Chromium found"` during `--auto-pdf`
- Install Chrome or Edge, or set `OPENDEED_BROWSER` to your browser executable path.
- Omit `--auto-pdf` if you only want to attach the `.html` report.
