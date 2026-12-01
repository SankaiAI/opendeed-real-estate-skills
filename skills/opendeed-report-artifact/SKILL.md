---
name: opendeed-report-artifact
description: Turn OpenDeed property due-diligence, comps, or market-comparison research into a single-file, shareable HTML report deck that opens as a Claude artifact, a local file, a static web page, or a PDF. Use when the user asks to make the research shareable, or asks for a report, deck, slides, PPT, one-pager, PDF, or artifact from OpenDeed results (including "把报告做成可分享的", "做成PPT", "生成报告").
---

# OpenDeed Shareable Report Artifact

You turn OpenDeed research into a report deck that someone else can open, read, and verify without you in the room. The output is one self-contained `.html` file: no CDN, no web fonts, no build step, so it renders the same in a Claude HTML artifact, a browser, a static host, or a printed PDF (one sheet per page).

The deck is **data-driven**. You write a `report.json` (numbers, sources, and the sentences that explain them); a bundled renderer draws the sheets, tables and charts. You never hand-write slide HTML or SVG coordinates. This keeps every chart faithful to the data and keeps the look consistent from deck to deck.

## Before you start

- The numbers must come from OpenDeed MCP tool results in this conversation (`get_property_history`, `search_recent_sales`, `get_area_snapshot`, `compare_areas`, ...). If the research has not been done yet, run the `opendeed-property-due-diligence` or `opendeed-market-comparison` workflow first. Never put a number in the deck that you cannot point to in a payload.
- Python 3.8+ must be available to run the build script (stdlib only).

## Workflow

### 1. Settle the brief (ask only what changes the output)

| Question | Default if the user does not say |
|---|---|
| Who will read it? (the buyer, a partner or family, a client) | The buyer, reading alone |
| Language: English or Chinese (`en` / `zh`) | The language of the conversation |
| Theme: `knight-wealth` (private wealth green & ivory), `savills-arch` (architectural charcoal & stone), `cbre-research` (institutional forest & crisp gray), `ft-broadsheet` (warm financial broadsheet), `obsidian-exec` (dark executive briefing) | Auto-selected by report type (`property_due_diligence` → `knight-wealth`, `market_comparison` → `cbre-research`, `comps_screen` → `ft-broadsheet`) |
| Any asking price or offer to place on the chart? | None |

Ask in one short message, or skip when the conversation already answers it.

### 2. Write the outline as finding titles

Pick a storyline from [references/storylines.md](references/storylines.md). Write the sheet titles first, each one a complete sentence that states what the sheet shows ("Three market sales since 2016; three other transfers are not market prices"), not a topic label ("Sales history"). Read the titles alone, top to bottom: they should tell the whole story. Aim for 6 to 10 sheets; the sources sheet is added automatically.

### 3. Write `report.json`

Follow [references/report-schema.md](references/report-schema.md) exactly. Key rules:

- Copy values verbatim from payloads. Derived values (price per square foot, sale-to-appraisal ratio, a median of listed sales) are allowed when you compute them from individual records and say so in the sheet `note`.
- Remove the subject property from its own comps before computing any comparison median.
- Missing values are `{"v": null, "na": "<reason>"}`. Never `0`, never blank, never estimated.
- Carry `lineage_id` on every metric from `get_area_snapshot` / `compare_areas`.
- Copy `sources[]` from the payloads (only `license_status: verified`), and gather the payload `caveats[]` into `meta.caveats`.
- Put the official links (`official_assessor_url`, `opendeed_url`) in `meta.links`.

Save it next to where the user wants the report, e.g. `reports/<slug>.report.json`.

### 4. Build and validate

```bash
python "<SKILL_ROOT>/scripts/build_deck.py" reports/<slug>.report.json -o reports/<slug>.html
```

The build refuses to write the file while there are errors: missing sources, bare nulls, `$0` used as a value, unflagged small samples, wording that breaks a data guardrail (calling gross yield a cap rate, population change "net migration", stating tax dollars), emoji, arrows, exclamation marks. Fix the JSON and rebuild. Warnings (filler phrases, all-caps, long titles) should be fixed too unless there is a clear reason to keep them. Use `--check` to validate without writing.

### 5. Review before delivering

Go through [references/checklist.md](references/checklist.md). If you can open a browser or take screenshots, look at every sheet at 1920x1080 and once at phone width. Fix overflow by cutting rows or splitting a sheet, never by shrinking type.

### 6. Deliver

Give the user the file path and the sharing options in [references/sharing.md](references/sharing.md). In two or three sentences, say what the deck concludes and what it cannot establish. Do not restate the whole deck.

## Design stance

The look follows **institutional real estate research publications** (Knight Frank *The Wealth Report*, Savills, CBRE, and *Financial Times* broadsheet journalism). Every deck opens with a deep atmospheric cover (subtle topographic contours + 35/65 parcel dossier), alternates dark/light rhythm via `section` dividers and high-contrast hero KPIs, and anchors every sheet with a structured provenance colophon along the bottom. Color carries meaning only: the theme accent highlights the subject property and key metrics, red/terracotta marks flagged transfers and warnings, and surfaces create quiet hierarchy without SaaS fluff. Readers can also switch among all 5 themes live in the browser toolbar. Read [references/design-system.md](references/design-system.md) before changing anything visual.

- Do not add CSS, gradients, icons, emoji, cards, shadows, or animation to the generated file.
- If the user wants their brand, change only the theme tokens in `assets/deck.css` (colors), and keep the semantic roles.
- If the user asks for a style this skill does not do (a pitch deck, a marketing flyer), say so and suggest a general slide skill; do not bend this one.

## Writing rules

- Titles state findings in sentence case. No questions, no exclamation marks, no all-caps words except acronyms (FHFA, ACS, OSPI, ZCTA).
- Plain verbs and specific numbers with units and periods: "sold at 1.00x its 2027 appraisal", not "priced competitively".
- Say what the data cannot tell. Every deck ends its argument with a `gaps` sheet.
- No sales language ("stunning", "hidden gem", "dream home"), no filler ("comprehensive", "dive into", "it's worth noting"), no forecasts ("will appreciate").
- Chinese decks: same rules; avoid "赋能", "全方位", "深度解析", "一文读懂" and similar.

## Non-negotiable data guardrails

These repeat the guardrails of the research skills because the deck is where they get lost:

- Appraised value is not a tax bill. Never state property tax dollars.
- Never interpolate between discrete sales and never treat `$0` or flagged transfers as prices.
- Never average medians across areas. Compare medians side by side.
- FHFA HPI is an index (2000 = 100), not dollars. Base-100 charts say what equals 100.
- Seattle-only crime metrics and county-only permits stay `N/A` elsewhere, never zero, never ranked.
- `sample_n < 10` needs a visible warning note on the sheet.
- Parcel numbers and ZIPs stay strings with leading zeros. No owner names.
- Only verified, MCP-enabled sources appear. Real data only: `is_demo: true` decks show a red band and must not be shared as research.

## Files

| Path | Purpose |
|---|---|
| `scripts/build_deck.py` | Validates `report.json` and writes the single-file HTML |
| `scripts/validate_report.py`, `scripts/copy_lint.py` | Schema, data guardrail, and copy checks used by the build |
| `assets/` | Shell HTML, design tokens and layout CSS, renderer JS (inlined at build time) |
| `references/report-schema.md` | The JSON contract and every slide type |
| `references/storylines.md` | Sheet sequences for due diligence, comps screens, and market comparisons |
| `references/design-system.md` | Visual direction, tokens, and the generated-look tells to avoid |
| `references/checklist.md` | Pre-delivery review |
| `references/sharing.md` | How to share the file (Claude artifact, static host, PDF) |
| `examples/` | A real due-diligence report built from live OpenDeed MCP data |
