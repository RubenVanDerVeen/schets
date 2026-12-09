# One grammar, one FnCompiler seam

- Date: 2026-12-09
- Status: active
- Source: docs/artifacts/features/schets/2026-12-09-schets-shared-syntax-design.md (matrium hook, carried constraints); carries private-console's 2026-10-22-plot-2d-shared-grammar-decision forward

## Choice
The shared regexes and the safe-subset compiler live exactly once in `src/grammar.ts`, and `safeSubsetCompiler` (wrapping `compileSurfaceFn`) is the single default implementation of the `FnCompiler` seam; a future matrium swap happens there, once, globally.

## Alternatives rejected

- Per-host or per-call compiler injection (options on render/plot/plot3d/live): violates the one-grammar constraint; a matrium swap would then need per-consumer edits and could drift.

## Revisit when

matrium lands and implements `FnCompiler`; the swap replaces the default in grammar in one change, and this entry is superseded by the matrium integration decision.
