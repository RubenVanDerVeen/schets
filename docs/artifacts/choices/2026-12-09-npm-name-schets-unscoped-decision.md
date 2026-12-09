# npm name: unscoped `schets`

- Date: 2026-12-09
- Status: active
- Source: docs/artifacts/features/schets/2026-12-09-schets-plugin-report.md (plan Task 1 step 1, Task 8)

## Choice
The package publishes under the unscoped npm name `schets`; `npm view schets version` returned 404 at scaffold time, so the name was confirmed free.

## Alternatives rejected

- Scoped fallback `@rubenvanderveen/schets`: only needed if the unscoped name was taken; it was not.

## Revisit when

The unscoped name is lost, squatted, or the package moves to an org scope; a rename is a breaking change for every import site (private-console, klad, the PDF fixture path).
