# OpenDeed Real Estate Agent Skills & MCP

Official, open-source **Agent Skills** and setup guide for the public read-only **[OpenDeed](https://opendeed.org) MCP Server** (`https://api.opendeed.org/mcp/`) — verified U.S. public-record real estate deeds, 26-year government tax appraisals, same-property-type comparable sales (comps), and neighborhood fundamentals (currently covering King County / Seattle / Bellevue, WA).

Works seamlessly with **Claude Code**, **OpenAI Codex CLI**, **Cursor**, **Antigravity**, and any MCP-compatible AI agent — **zero API key, zero scrapers, zero owner PII**.

## Quick Start (1 Minute)

### 1. Connect the OpenDeed Remote HTTP MCP Server

**Claude Code:**
```bash
claude mcp add --transport http -s user opendeed https://api.opendeed.org/mcp/
```

**Codex CLI:**
```bash
codex mcp add opendeed --url https://api.opendeed.org/mcp/
```

**Cursor / Antigravity / Generic MCP JSON:**
```json
{
  "mcpServers": {
    "opendeed": {
      "url": "https://api.opendeed.org/mcp/"
    }
  }
}
```

### 2. Install the Official Real Estate Research Skills

```bash
npx skills add SankaiAI/opendeed-real-estate-skills
```

## Included Agent Skills

| Skill | Use Cases | MCP Tools Orchestrated |
|---|---|---|
| [`opendeed-property-due-diligence`](./skills/opendeed-property-due-diligence/SKILL.md) | Audit any King County home by **address, 10-digit parcel PIN, or pasted Zillow / Redfin URL**: 26-year recorded closed deeds (`$0` transfers separated), land vs. building tax appraisals, same-type comparable sales (`sfr` / `townhouse` / `condo` / `multifamily`), and WA OSPI school context. | `get_property_history`, `search_recent_sales`, `get_area_snapshot`, `search_geographies` |
| [`opendeed-market-comparison`](./skills/opendeed-market-comparison/SKILL.md) | Compare King County cities & ZIP codes (ZCTAs) across **17 public-record metrics**: FHFA House Price Index (1975–2025), WA OSPI public school Math/ELA proficiency, LEHD workplace jobs, Census population/income/rent/vacancy, county building permits, Seattle NIBRS crime, and Sound Transit stops. | `search_geographies`, `list_metrics`, `get_area_snapshot`, `compare_areas`, `get_source_lineage` |
| [`opendeed-report-artifact`](./skills/opendeed-report-artifact/SKILL.md) | Turn OpenDeed property due-diligence, comps, or market-comparison research into a **single-file, zero-dependency, print-ready HTML report deck** (Claude HTML artifact, local file, static page, or 16:9 PDF) using a plat-sheet design system with built-in data-guardrail & copy validation. | Consumes MCP research payloads (`report.json` → `build_deck.py`) |
| [`opendeed-wechat-share`](./skills/opendeed-wechat-share/SKILL.md) | Deliver an OpenDeed report (**text summary + auto-exported 16:9 PDF + self-contained HTML**) directly to your dedicated **WeChat ClawBot** chat window via the official WeChat iLink Bot API, with an optional two-way bridge to operate local Claude Code / Codex from phone WeChat. | Zero-dependency Node.js CLI (`wechat-auth.mjs`, `export-pdf.mjs`, `wechat-send.mjs`, `wechat-bridge.mjs`) |
| [`opendeed-email-share`](./skills/opendeed-email-share/SKILL.md) | Email an OpenDeed report (**clean plain+HTML summary + auto-exported 16:9 PDF + self-contained HTML attachment**) via Gmail, iCloud, Outlook, QQ/163 Mail, Fastmail, custom SMTP, `gog` Gmail OAuth CLI, or Resend (60-second setup, zero `pip install`). | Zero-dependency Python CLI (`email_auth.py`, `export_pdf.py`, `email_send.py`) |

## Exposed Read-Only MCP Tools (`https://api.opendeed.org/mcp/`)

| Tool | Description |
|---|---|
| `get_property_history` | 26-year non-PII deeds & annual tax appraisals by PIN, address, or Zillow/Redfin URL |
| `search_recent_sales` | Comparable closed sales filtered by city/ZIP, price range & property type (`sfr`, `townhouse`, `condo`, `multifamily`) |
| `compare_areas` | Multi-city & ZIP time series across 17 public-record metrics (`raw`, `base_100`, `pct_change`) |
| `get_area_snapshot` | Latest cross-dimensional snapshot (schools, income, rent, vacancy, jobs, HPI) for one area |
| `search_geographies` | Resolve standardized County, City (`place`), and `ZCTA5` IDs |
| `list_metrics` | Inspect units, allowed granularities, and statistical guardrails |
| `get_source_lineage` | Trace any observation `lineage_id` back to its raw dataset and license URL |

## Try Asking Your AI

- *"Audit `https://www.zillow.com/homes/10207-NE-60th-St-Kirkland-WA-98033_rb/`, pull recent same-type comps in the same ZIP, and check local public school math & reading proficiency."*
- *"Find the 10 most recent Condo closed sales in Bellevue `98004`, compute median sale price, and compare Bellevue vs. Seattle on FHFA HPI and WA OSPI school proficiency."*
- *"Turn this due-diligence audit into a shareable HTML report deck I can open as a Claude artifact or export to PDF."*
- *"Send this OpenDeed report to my WeChat as both a 16:9 PDF and HTML file."*
- *"Email this Bellevue due-diligence report (PDF + HTML) to my Gmail and CC my partner."*

## Demo: Real Estate Report Delivered Straight to WeChat

> End-to-end walkthrough: `opendeed-property-due-diligence` → `opendeed-report-artifact` (16:9 plat-sheet deck) → `opendeed-wechat-share` (auto-exported PDF + HTML previewed right inside mobile WeChat).

<a href="./assets/wechat-share-demo.mp4">
  <img src="./assets/wechat-share-demo-poster.jpg" width="260" alt="OpenDeed report PDF & HTML delivered to WeChat ClawBot demo" />
</a>

- [Watch demo video (`wechat-share-demo.mp4`, 61s, 2.8 MB)](./assets/wechat-share-demo.mp4)

## Data Integrity, Licensing & Privacy

- **Zero Fake Data**: Missing values are always `null` / `N/A` (never fabricated `0`), medians are never averaged across areas, and `$0` non-arm's-length transfers are explicitly separated from market sales.
- **Strict MCP Isolation**: The remote MCP endpoint reads exclusively from PostgreSQL `mcp_readonly` views backed by redistributable government datasets (King County Assessor & GIS, U.S. Census / LEHD, FHFA, WA OSPI, Seattle PD, Sound Transit). Restricted commercial feeds (Zillow Research ZHVI, Realtor.com) remain Web-only on [opendeed.org/explore](https://opendeed.org/explore).
- **Privacy Minimized**: Owner names and mailing addresses are strictly excluded per WA RCW 42.56.070(9).

## Links

- **Interactive Web Atlas**: [https://opendeed.org](https://opendeed.org)
- **Explore Map**: [https://opendeed.org/explore](https://opendeed.org/explore)
- **Data Sources & Licenses**: [https://opendeed.org/sources](https://opendeed.org/sources)
- **Remote MCP Endpoint**: `https://api.opendeed.org/mcp/`

## License

MIT License — see [LICENSE](./LICENSE).
