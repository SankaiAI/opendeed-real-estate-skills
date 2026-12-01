# Sharing the Built HTML Report

`build_deck.py` produces one self-contained `.html` file (typically 50–80 KB) with zero external network requests.

## 1. Claude Artifact (Claude.ai / Claude Desktop / Claude Code)
- Because CSS, JS, and JSON data are inlined with no external CDN or font dependencies, the file renders directly inside Claude's sandboxed HTML artifact viewer.
- In Claude.ai or Claude Desktop, output or attach the generated HTML as an HTML artifact and click **Publish / Share** to get a shareable link.
- Readers can use `←` / `→` keys, swipe, or click **Reading view** for vertical scrolling.

## 2. Local file (email, Slack, AirDrop, WeChat)
- Send the single `.html` file directly; the recipient double-clicks it in any browser (Chrome, Safari, Edge, Firefox) with no internet connection required.
- URL parameters supported:
  - `?view=sheet` — force 16:9 presentation mode
  - `?view=read` — force vertical reading mode (automatic on portrait phones)
  - `#3` — jump directly to sheet 3

## 3. Static web URL (zero-config hosting)
- Drop the `.html` file (renamed to `index.html` in a folder) onto **Cloudflare Pages**, **Vercel**, **Netlify Drop**, or **GitHub Pages** for an instant public URL.

## 4. PDF export (one sheet per page)
- Open the `.html` file in Chrome or Edge, press `Ctrl+P` / `Cmd+P`, choose **Save as PDF**, set **Margins: None** and enable **Background graphics**.
- `@page { size: 1920px 1080px; margin: 0; }` and `@media print` hide the navigation controls and place each sheet on its own 16:9 page.
