# Design System: Institutional Real Estate Research

OpenDeed decks combine **institutional real estate editorial craft** (Knight Frank *The Wealth Report*, Savills residential monographs, CBRE market research, and *Financial Times* broadsheets) with **deterministic, zero-hallucination data rendering**.

## Core choices

- **Fixed 1920×1080 sheet stage**: scales uniformly to fit the viewport in Sheet view, stacks vertically in Reading view (automatic on portrait phones), and prints 1 sheet per page (`@page { size: 1920px 1080px; }` with `print-color-adjust: exact`).
- **Dark-to-light editorial pacing**: Deep atmospheric covers (`.sheet-cover`) with subtle topographic contour geometry and 35/65 parcel dossiers, optional dark `section` dividers, and warm tinted data sheets so consecutive slides never blur together.
- **Structured provenance colophon**: Five labeled cells along the bottom (`OpenDeed`, `Subject`, `Data as of`, `Source`, `Sheet X of N`) plus a crisp monospace eyebrow above every content slide.
- **Typography (zero external requests)**:
  - Display & editorial headings: classical book serifs (`Iowan Old Style` / `Palatino` / `Songti SC` / `Noto Serif CJK SC`), or crisp geometric sans in `cbre-research`.
  - Body & UI: humanist sans (`Avenir Next` / `SF Pro Display` / `Segoe UI Variable Display` / `PingFang SC`).
  - Numbers, eyebrows, kickers, axis labels: crisp monospace (`SF Mono` / `Cascadia Mono` / `Consolas`) with `tabular-nums lining-nums`.
- **Live Theme Switcher**: Every built HTML deck includes a compact theme selector in the browser toolbar (hidden in PDF print) so any reader can switch among all 5 institutional themes on the fly.

## 5 Institutional Themes (`meta.theme`)

| Theme | Reference Aesthetic | Palette | Default For |
|---|---|---|---|
| `knight-wealth` | Knight Frank *The Wealth Report* | Deep pine cover `#0D2621`, warm ivory `#F6F2EA`, antique brass `#C5A059`, pine accent `#0F4C3A` | `property_due_diligence` |
| `savills-arch` | Savills Architectural Monograph | Warm charcoal `#191B1E`, plaster white `#F4F1EC`, sage `#355E4E`, terracotta `#B85A3A` | Buyer & architecture-focused decks |
| `cbre-research` | CBRE Institutional Research | Forest green `#003F2D`, crisp cool gray `#F7F9F8`, emerald `#006A4E`, Swiss sans typography | `market_comparison` |
| `ft-broadsheet` | *Financial Times* Data Journalism | Warm espresso cover `#241F1C`, FT salmon paper `#FFF1E5`, deep teal `#0D5C75`, claret `#990F3D` | `comps_screen` |
| `obsidian-exec` | Dark Executive Briefing | Obsidian `#0B0D11`, slate surface `#1A1F28`, champagne gold `#D4AF6A`, teal `#5EB5A6` | Live screen-sharing & dark-mode reading |

Legacy theme names (`plat` → `knight-wealth`, `diazo` → `cbre-research`, `projector` → `obsidian-exec`) remain valid for backward compatibility.

## Anti-AI-slop guardrails (enforced by CSS + `copy_lint.py`)

- **No** purple-to-blue gradients, glassmorphism, floating rounded SaaS cards, or heavy drop shadows.
- **No** emoji, arrows (`→`, `->`, `=>`), or exclamation marks in report copy.
- **No** staggered slide-up animations on every element; only a quiet 180ms sheet cross-fade (`prefers-reduced-motion` respected).
- **No** decorative fake data, smoothed/interpolated sales lines, or unflagged `$0` transfers.
