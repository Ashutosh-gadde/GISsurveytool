# OpenGeoConvert — Maharashtra Land Surveyor Suite

## Included Files
- `web/core/filename.js` — Replaces timestamped filenames with `Output_<InputName>.<ext>` (prevents double `Output_Output_`).
- `web/tools/areaConverter.js` — Hectare (Ha), Are (R), Sq. Meter, Guntha, Acre conversions + ROR/7-12 mismatch checker.
- `web/tools/parcelGeometryQc.js` — Unclosed ring, duplicate vertex, sliver/zero area, and Gat/Survey/PIN ID checks.
- `web/tools/surveyNumberTools.js` — Missing & duplicate Survey/Gat/PIN/Join_No attribute auditor.
- `web/tools/boundaryAlignment.js` — Near-miss vertex / snap tolerance inspector across adjacent parcels.
- `web/tools/fieldSurveyHelper.js` — Ring perimeter & traverse closure calculator.
- `web/index.html`, `web/styles.css`, `web/app.js` — Redesigned 3-panel surveyor workbench UI.

## Quick Integration
1. Extract this ZIP into your repository root (or copy the `web/` contents into your existing `web/` folder).
2. Connect your existing `kml.js` and `shp.js` parsers inside `web/app.js` where `currentGeoJson` is populated.
3. Push to GitHub to deploy automatically via your existing `.github/workflows/pages.yml`.
