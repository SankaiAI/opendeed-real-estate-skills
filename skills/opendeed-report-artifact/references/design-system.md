# Design System: The Plat Sheet

Real estate public records have a native visual language: **county plat sheets, assessor property cards, and land-survey drawings**. Every sheet in this skill follows that grammar instead of a generic slide template.

## Core choices

- **Fixed 1920×1080 sheet stage**: scales uniformly to fit the viewport in Sheet view, stacks vertically in Reading view (automatic on portrait phones), and prints 1 sheet per page (`@page { size: 1920px 1080px; }`).
- **Title block along the bottom**: five labeled cells (`OpenDeed`, `Subject`, `Data as of`, `Source`, `Sheet X of N`). Provenance is structural, not an afterthought in a tiny footer.
- **Typography**:
  - Display & reading text: system book serif (`Charter` / `Sitka Text` / `Iowan Old Style` / `Source Han Serif SC` / `Georgia`).
  - Tables, charts, labels, title block: humanist sans (`Avenir Next` / `Segoe UI` / `PingFang SC`) with `tabular-nums lining-nums` on every number.
  - Zero external font requests: renders identically offline and inside sandboxed Claude HTML artifacts.
- **Color carries meaning only**:
  - Paper & ink carry 95% of every sheet.
  - `--accent` marks the **subject property** or highlighted series and improvement bars.
  - `--flag` marks **non-arm's-length transfers, warnings, asking price lines, and demo bands**.
  - Never use color decoratively (no colored card backgrounds, no gradients, no tinted badges).

## Themes (`meta.theme`)

| Theme | Palette | When to use |
|---|---|---|
| `plat` *(default)* | Warm rag paper `#F4F5F2`, slate ink `#22262A`, survey green `#2C6A55`, iron-oxide flag `#A4412D` | Default for sharing, reading, and PDF export |
| `diazo` | White `#FFFFFF`, blueprint navy `#1E2B48`, diazo blue `#2F55A4`, ochre flag `#A65A17` | Formal printouts or crisp white-background decks |
| `projector` | Charcoal slate `#23272B`, warm off-white `#ECEAE4`, sage `#8DC2AA`, amber flag `#E59B62` | Screen-sharing in dark rooms or live walkthroughs |

## Anti-AI-slop rules (enforced by CSS + `copy_lint.py`)

This skill intentionally avoids the recurring tells of AI-generated decks:

- **No** purple-to-blue gradients, glassmorphism, floating rounded SaaS cards, or drop shadows.
- **No** Claude terracotta (`#D97757`) on cream defaults.
- **No** tracked-out ALL-CAPS eyebrow labels above every heading, no decorative `01 / 02 / 03` badges, no `'A · B · C'` middle-dot strings.
- **No** emoji, no arrows (`→`, `->`, `=>`) in copy, no exclamation marks.
- **No** staggered fade-and-slide-up animations on every element; only a quiet 180ms sheet cross-fade (`prefers-reduced-motion` respected).
- **No** highlighting one word in a headline in italic or accent color.
