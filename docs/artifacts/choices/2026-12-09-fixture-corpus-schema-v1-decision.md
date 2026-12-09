# Fixture corpus schema v1

- Date: 2026-12-09
- Status: active
- Source: docs/artifacts/features/schets/2026-12-09-schets-plugin-plan.md (Task 7); design section Conformance fixtures

## Choice
`fixtures/grammar.json` (schema `version: 1`) is the cross-language grammar contract: eight case sections (`imgSize`, `wikilink`, `citation`, `fenceOpen`, `columnsSplit`, `mathAmount`, `plotToken`, `curveColors`), 5-10 cases each, negative cases included; `curveColors` deep-equals `CURVE_COLORS`. schets asserts the corpus through the renderer's real output (host div classes, `md-col` counts) because `src/render.ts` and `src/live.ts` expose only their public API, never internal regexes.

## Alternatives rejected

- Exporting the fence-open and columns-split regexes for direct corpus assertion: widens the public API for test convenience only.
- Vendoring the corpus into private-console: two copies rot; its `test_pdf_render_grammar.py` reads `frontend/node_modules/schets/fixtures/grammar.json` directly instead.

## Revisit when

The grammar gains a construct the corpus cannot express: bump the schema version and coordinate the migration with the Python consumer, both sides in lockstep.
