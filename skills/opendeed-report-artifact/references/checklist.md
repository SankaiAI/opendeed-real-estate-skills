# Pre-Delivery Checklist

Run through this list after `build_deck.py` exits `0` and before handing the HTML file to the user.

## 1. Data fidelity
- [ ] Every number matches an OpenDeed MCP tool payload in this conversation (or is explicitly computed from listed rows and explained in the sheet `note`).
- [ ] On single-property due diligence, the subject's own sale is excluded from the comps comparison median.
- [ ] Non-arm's-length and `$0` transfers appear only in flagged rows and are excluded from all price summaries.
- [ ] Every missing or unsupported metric uses `{"v": null, "na": "<reason>"}` and never `0`.
- [ ] `sample_n < 10` carries a `note_kind: "warning"` note.
- [ ] `is_demo` is `false` (never deliver a demo deck as research).

## 2. Provenance & links
- [ ] Final `Sources and verification` sheet lists every cited dataset with `license_status: verified` and clickable `landing_url`.
- [ ] `meta.links` includes `opendeed_url` and `official_assessor_url` (for parcel reports).
- [ ] `lineage_id` values from `get_area_snapshot` / `compare_areas` are attached to their cells so they appear on the sources sheet.
- [ ] All material caveats from the MCP payloads are in `meta.caveats`.

## 3. Copy & structure
- [ ] Read only the sheet titles from sheet 2 to the end: they tell the full story as complete sentences.
- [ ] `build_deck.py` reports 0 errors and 0 unexplained warnings.
- [ ] No tax-bill estimates, no "net migration" for total population, no "cap rate" for gross rent yield, no dollar sign on FHFA HPI.
- [ ] A `gaps` sheet is included before `sources`.

## 4. Visual check (when browser/screenshot tools are available)
- [ ] Open the built `.html` at `1920×1080` (`?view=sheet`) and step through every sheet: no clipped chart labels, no overlapping text, no vertical overflow (`scrollHeight <= clientHeight`).
- [ ] Open at phone width (`390×844`): switches automatically to Reading view and remains legible.
- [ ] Print preview (`Ctrl/Cmd+P` → Save as PDF): one sheet per page, background colors preserved, nav chrome hidden.
