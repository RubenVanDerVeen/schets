# rewriteExprToMath returns string

- Date: 2026-12-09
- Status: active
- Source: docs/artifacts/features/schets/2026-12-09-schets-plugin-report.md (deviation 1); plan Task 2 binding Interfaces

## Choice
`rewriteExprToMath` returns `string` (the raw-expression fallback included) rather than private-console's `string | null`; the null branch cannot occur, so the fallback lives inside the function.

## Alternatives rejected

- private-console's `string | null` with the fallback in the plot.ts caller: the plan's binding Interfaces pin the simpler contract; callers behave identically either way.

## Revisit when

A caller needs to distinguish "rewritten" from "raw fallback" (private-console's plot.ts used the null for exactly that); until then the simpler type is the published API.
