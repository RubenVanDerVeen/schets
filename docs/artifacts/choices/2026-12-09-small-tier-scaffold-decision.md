# Small-tier project scaffold

- Date: 2026-12-09
- Status: active
- Source: docs/artifacts/features/schets/2026-12-09-schets-plugin-plan.md (Task 1); AGENTS.md

## Choice
The repo is standardized at the project-standardization small tier: one `AGENTS.md` (60 lines) + `CLAUDE.md` shim + `STANDARDS.md` + `.githooks/` + `docs/artifacts/`, with no `.agents/` topic split.

## Alternatives rejected

- Medium tier (`.agents/<topic>.md` files + auto-imports): needs multiple subsystems or persistent state; schets is one 8-module library.

## Revisit when

The repo grows past the small-tier heuristics (30+ source files, multiple subsystems, a second runtime); graduate up, never down.
