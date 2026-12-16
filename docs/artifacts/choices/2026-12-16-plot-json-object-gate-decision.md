# Decision: adopt klad's object-only plot-JSON gate (third klad adoption)

- Date: 2026-12-16
- Status: accepted
- Source: docs/artifacts/features/plot-json-object-gate/2026-12-16-plot-json-object-gate-plan.md (Task 1)

## Context

schets 0.1.0 renders valid-but-non-object plot-fence JSON (`"x"`, `[1,2]`, `5`, `true`) as a
silent empty chart. klad's pre-migration renderer (deleted `src/rich-blocks.ts`, commit
`8408e23`) answered the same payloads with the `plot-error` path. klad pinned the gap as a
skipped test and a decision record (klad `docs/artifacts/choices/2026-12-15-schets-plot-object-gate-gap-decision.md`)
rather than patching it locally: the gate belongs in schets.

The 2026-12-09 shared-syntax design positions klad's render/rich-blocks as divergence
references, not port targets, except two adoptions (multiline `$$`, frontmatter-table).

## Decision

Adopt klad's object-only plot gate as the **third klad adoption**. In `renderPlotBlocks'`
mount loop, plot JSON that parses successfully but is not an object (`null`, an array, or a
scalar) takes the same error path as invalid JSON (`plot-error` class + visible source).
Predicate, byte-compatible with klad's original:

    parsed === null || typeof parsed !== "object" || Array.isArray(parsed)

Object payloads (including `{}`) keep all current behavior: 2D function-plot path, 3D routing
(`type: surface|line|vector`), unknown-`type` error. Both `renderPlotBlocks` and `watchPlots`
inherit the gate (they converge on the same mount loop). The 2026-12-09 design doc stays
unedited; this entry extends its adoptions list from two to three.

Alternatives rejected: a klad-shaped `parsePlotSrc` helper (single call site, indirection
without a second consumer); unifying all parse sites behind one helper (touches
`renderIntoWrap`'s signature and the reset-view closure for no behavioral gain).

## Consequences

- Error-path correction only, no API change: released as patch **0.1.1**.
- klad's revisit trigger (from its gap decision) fires after publish: bump the `schets`
  dependency, un-skip the pinned test, drop the CHANGELOG Known-issues entry. klad's
  `^0.1.0` range already admits 0.1.1.
- hermes-console inherits the stricter behavior (garbage payloads show `plot-error` instead
  of an empty chart), intended unification; its suite has no pin of the old behavior.
