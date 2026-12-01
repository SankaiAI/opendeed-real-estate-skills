# Storylines

Pick the sequence that matches the research. Aim for **6 to 10 sheets** (the `sources` sheet is appended automatically). Write every sheet `title` as a complete finding sentence before filling data.

## 1. Single-property due diligence (`kind: "property_due_diligence"`)

Pairs with `opendeed-property-due-diligence` (Workflow A).

1. `cover` — Address, subtitle (asking price or sale date), 2-sentence verdict, parcel profile register (PIN, type, year built, sqft).
2. `finding` — The bottom line: 1–2 sentence statement + 3 ledger numbers (asking or sale price, sale/asking ÷ latest appraisal, `$/sq ft` vs. same-type comps median).
3. `price_position` — Dot strip of same-type comps (`search_recent_sales`) with subject, asking price (if any), and latest appraisal marked on the axis. Exclude the subject's own sale from the comps median.
4. `table` (deed ledger) — Chronological recorded transfers from `get_property_history`, separating arm's-length market sales from flagged / `$0` transfers (`flag` column states the exact `exclusion_reason`).
5. `appraisal_history` — Stacked bars of land vs. improvement appraised value by tax year (highlights land-share shift or new construction).
6. `table` (comps) — Individual comparable sales sorted by `$/sq ft` or date, with clickable `opendeed_url` on each address and the subject highlighted if present. Keep to ≤ 15 rows.
7. `facts` (neighborhood context) — City-level `get_area_snapshot` grouped into Public schools (WA OSPI), Households (ACS income, rent, gross yield), and Supply & access (vacancy, LEHD jobs, population, Sound Transit).
8. `gaps` — What public records do not establish (condition, concessions, parcel school boundary, actual tax levy, small-window variance, excluded owner PII).
9. *(auto)* `sources` — Verified source links, direct assessor/OpenDeed verification links, caveats, and lineage IDs.

## 2. Multi-area market comparison (`kind: "market_comparison"`)

Pairs with `opendeed-market-comparison`.

1. `cover` — Areas compared, time window, 2-sentence core trade-off, scope register (geography IDs, boundary note on ZCTA vs. USPS ZIP).
2. `finding` — The central trade-off in one sentence + 3 headline contrasts.
3. `comparison` — Side-by-side matrix of latest metrics across areas (valuation, income, schools, jobs, rent/yield, vacancy, safety). Missing coverage (e.g. Seattle-only crime in Bellevue) must be `{"v": null, "na": "..."}` — never `0`.
4. `trend` (long-term appreciation) — `fhfa_hpi_index` (`normalization: "raw"` or `"base_100"`, stating `2000 = 100` in `unit_label`). Never label HPI as dollars.
5. `trend` (fundamentals driver) — Second time series from `compare_areas` (e.g., `workplace_jobs_total` with `normalization: "base_100"`, or `school_math_proficiency_pct` with `normalization: "raw"`).
6. `text` or `facts` — Supply, transit, or county-level context (e.g. `building_permits_units` kept explicitly at `county:53033`, never disaggregated to cities/ZIPs).
7. `gaps` — Scope boundaries (commercial listing data excluded from MCP, ZCTA approximation, school district boundaries, ACS MOE).
8. *(auto)* `sources`

## 3. Area comps & deal screen (`kind: "comps_screen"`)

Pairs with `opendeed-property-due-diligence` (Workflow B).

1. `cover` — Location, property type, budget filter, sample size (`sample_n` of `total_matching`), median price.
2. `finding` — Price range, median, and sale-to-appraisal spread.
3. `price_position` — Distribution of the screened sales (`usd` or `usd_sqft`) with median marked.
4. `table` — Full screened table (address linked to `opendeed_url`, date, price, sqft, year built, `$/sq ft`, appraisal, ratio). Split into two sheets if > 15 rows.
5. `facts` (optional) — Area snapshot for the screened city.
6. `gaps` — Screening limitations (sample window, interior condition, non-public concessions).
7. *(auto)* `sources`
