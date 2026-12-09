# Live math chips unified, chunker atomic-region extension

- Date: 2026-12-09
- Status: active
- Source: docs/artifacts/features/schets/2026-12-09-schets-plugin-report.md (deviation 13); design behavior unification 1

## Choice
The live `$$…$$` chip rules equal the render arm's (trim branch, pure-amount guard, closing `$$` not followed by a digit), and the chunker gained an atomic-region extension so a chip spanning a blank line survives; this closes private-console's own documented ponytail limitation.

## Alternatives rejected

- Porting private-console's chip rules as-is: would leave the live arm stricter than the render arm and the documented limitation open.

## Revisit when

Chunker performance matters on pathological notes: the chip look-ahead is O(lines) per blank line inside an open chip (quadratic worst case); a smarter scanner can replace it behind the same tests.
