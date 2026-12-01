# Report JSON Schema (`opendeed.report/v1`)

`build_deck.py` validates every report against this contract before writing HTML. The renderer only plots what is in this JSON; it never interpolates, smooths, or computes statistics.

## Top-level structure

```json
{
  "schema": "opendeed.report/v1",
  "meta": {
    "kind": "property_due_diligence | market_comparison | comps_screen | custom",
    "title": "4282 131st Pl SE, Bellevue",
    "subtitle": "Optional one-line context",
    "subject_ref": "PIN 1524059007",
    "as_of": "2026-11-30",
    "theme": "knight-wealth | savills-arch | cbre-research | ft-broadsheet | obsidian-exec",
    "lang": "en | zh",
    "is_demo": false,
    "links": [{ "label": "OpenDeed parcel page", "url": "https://opendeed.org/property/..." }],
    "caveats": ["Copied verbatim from MCP payloads plus report-specific caveats."]
  },
  "sources": [
    {
      "id": "county_sales",
      "short_name": "King County Assessor",
      "name": "King County Real Property Parcels, Appraised Values & Sales (Non-PII)",
      "publisher": "King County GIS / Department of Assessments",
      "landing_url": "https://kingcounty.gov/...",
      "license_status": "verified",
      "as_of": "2026-11-30"
    }
  ],
  "slides": [ ]
}
```

- `sources[]`: copy from MCP payloads. Every source must have `license_status: "verified"` and an `https://` `landing_url`.
- `slides[0]` must have `type: "cover"`. Do not add a `sources` slide manually; the renderer appends it automatically as the final sheet.

## Values and formats

Any numeric or text cell can be a bare primitive or an object:

```json
{ "v": 2721000, "fmt": "usd", "lineage_id": "optional-uuid", "url": "optional-https-link" }
{ "v": null, "na": "City of Seattle jurisdiction only; not reported for Bellevue" }
```

- Bare `null` is rejected. Every missing value must be `{"v": null, "na": "<reason>"}`, which renders as `N/A` with a numbered footnote on the sheet.
- `$0` is rejected on money formats (`usd`, `usd_compact`, `usd_sqft`) unless it sits inside a `table` row with a non-empty `flag`.
- Parcel numbers (`pin`, `parcel_number`) and ZIPs (`zip`, `zip5`, `zcta`) must be strings so leading zeros survive.

Supported `fmt` values: `usd`, `usd_compact`, `usd_sqft`, `pct`, `pct_change`, `pp`, `int`, `dec1`, `ratio`, `index`, `year`, `date` (`YYYY-MM-DD`), `text`.

## Slide types

Every slide needs a unique lowercase slug `id`. Every slide except `cover` needs a `title` (a finding sentence, under 110 characters). Every data slide (`finding`, `facts`, `table`, `price_position`, `appraisal_history`, `trend`, `comparison`) must list `sources: ["<source_id>"]`. Any slide may include `note` (string) and `note_kind: "warning"`.

| Type | Use for | Required / key fields |
|---|---|---|
| `cover` | Sheet 1 | `summary` (2–3 sentences), optional `coordinates`, `facts: [{label, value, fmt?}]` |
| `section` | Optional dark chapter divider | `title`, optional `num` (e.g. `"02"`), optional `subtitle` |
| `finding` | Executive conclusion | `statement` (1–2 sentences, ≤ 160 chars), `points: [{value, fmt?, label, detail?}]` (2–4 items) |
| `facts` | Grouped metrics (e.g. area snapshot) | `groups: [{heading, rows: [{label, period?, value, fmt?}]}]` (2–3 columns) |
| `table` | Deed ledger, comps list, screening results | `columns: [{key, label, fmt?, align?}]`, `rows: [{cells: {key: val}, highlight?, flag?}]`, optional `flag_label`, `summary: {key: val}` |
| `price_position` | Dot strip of comps + subject / asking / appraisal lines | `comps: [{label, v}]`, `sample_n` (int), optional `total_matching`, `axis_fmt` (`usd` or `usd_sqft`), `median: {v, label?}`, `markers: [{label, v, kind: "subject"\|"asking"\|"appraisal"\|"reference"}]`, `scope`. If `sample_n < 10`, `note` + `note_kind: "warning"` is required. |
| `appraisal_history` | 26-year stacked land vs. building bars | `years: [{year, land, improvement}]` in ascending integer `year` order |
| `trend` | Multi-area time series (`compare_areas`) | `normalization: "raw"\|"base_100"\|"pct_change"`, `unit_label` (must state what equals 100 when `base_100`), `value_fmt`, optional `highlight` (series name), `series: [{name, points: [["YYYY-MM-DD", number\|null]]}]`. Nulls break the line; no interpolation. |
| `comparison` | Side-by-side multi-area table | `areas: ["Seattle", "Bellevue"]`, optional `metric_label`, `metrics: [{label, period?, fmt?, better?: "higher"\|"lower", values: [val, ...]}]`. Only highlights `better` when every area has a numeric value (never ranks when any area is `N/A`). |
| `gaps` | What the public record does not establish | `items: [{what, why}]` (4–6 items) |
| `text` | Short analytical memo when no chart fits | `paragraphs: ["..."]`, optional `aside` |
