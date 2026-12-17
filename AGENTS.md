# schets: Agent Notes

Context for AI coding agents following the agents.md convention (opencode, Codex, Cursor, Aider, GitHub Copilot). Claude Code reads the `CLAUDE.md` shim at the repo root. Auto-loaded each session; start here.

Tier: small.

## What this is

schets is a framework-agnostic TypeScript ESM npm package that owns the shared custom note syntax (columns, mermaid and plot fences, KaTeX math, image width suffixes, citations, wikilinks): grammar, rendered output, lazy render hosts, and live-editor round-trip. Extracted from two sibling projects (primary port source + divergence reference) and consumed by both; identities, paths, and sync obligations stay machine-local in `.agents/sibling-repos.md`.

## Stack

- TypeScript ~6.0, ESM only, strict; tsc emits `dist/` with declarations.
- vitest + jsdom; npm; Node >= 22.
- Peers: marked (^15 or ^18), marked-katex-extension, katex, dompurify. mermaid, function-plot, plotly are lazy dynamic imports only, never declared dependencies.

## Critical conventions

- Port sources are READ-ONLY: ports read from them, every edit lands here. Which repos and where: `.agents/sibling-repos.md` (machine-local).
- No Svelte, no Tauri imports. Framework-agnostic TS only.
- Binding contract: `docs/artifacts/features/schets/2026-12-09-schets-shared-syntax-design.md` + `2026-12-09-schets-plugin-plan.md`. API names in the design are binding; source anchors are function names, not line numbers.
- One grammar, all renderers: shared regexes and the safe-subset fn compiler live once in `src/grammar.ts`; wikilink and citation patterns stay byte-compatible with the Python twins in the port-source repo (see `.agents/sibling-repos.md`).

## Commands

- `npm run typecheck && npx vitest run`: full gate, run both after every task.
- `npm run build`: tsc emit to `dist/`.
- `npm pack --dry-run`: package contents check (dist + fixtures, never src or tests).

## Adding features, modules, or components

When you add a new feature or module, update every catalog that lists the existing set in the same commit.

- `package.json` `exports` map: the subpath list (one entry per `src/<module>.ts`).
- `README.md`: module list + quick starts.
- `CHANGELOG.md` `[Unreleased]`: user-visible change.
- `fixtures/grammar.json` + `src/fixtures.test.ts`: grammar conformance corpus.

Red flags (any one = stop and fix before committing): the new item is in the source tree but not in any catalog above; the user had to remind you to update a doc; two catalogs disagree.

## Git & workflow

- Repo: https://github.com/RubenVanDerVeen/schets (remote added and `main` pushed in plan Task 8).
- **No commit/push without explicit user instruction.** Default: every commit waits for the user.
- **Carve-out: plan execution.** While executing an approved plan under `docs/artifacts/features/<feature>/`, the agent commits on its own volition at the boundaries the plan specifies. Outside an approved plan the default rule applies.
- **Feature branches by default** (`feat/<scope>`, `fix/<scope>`, `chore/<scope>` per Conventional Branch 1.1.0); small fixes can land on `main`.
- Commits: Conventional Commits 1.0.0 (`<type>(<scope>): <description>`), enforced by `.githooks/commit-msg` (activate per clone: `git config core.hooksPath .githooks`; bypass: `git commit --no-verify`).
- Agent attribution: agent-authored commits carry `Co-Authored-By: <provider>/<model>` and `Agent-Role: <role>` trailers; human-only commits carry none. Full rule: `STANDARDS.md`.
- One logical change = one commit, never per tweak. Standing verification: `stdctl check` (exit 0 clean).

### Versioning

- **Canonical source:** `package.json` `version` (no other sync targets).
- **Policy:** SemVer 2.0.0; during 0.x, `0.X+1.0` MAY break and `0.X.Y+1` is fix-only. Decision table + release-cut recipe: `references/versioning.md` in the `project-standardization` skill.
- **Trigger:** plan execution appends to `[Unreleased]` in `CHANGELOG.md`; version bumps happen at plan close-out or a deliberate release cut.
- **Releasing:** tags `v*` (CI runs on push and PR); publishing is manual (`npm publish --access public` after the suite is green). Last release: **v0.1.1** (2026-12-16, live on npm as `schets@0.1.1`; tag + GitHub release `v0.1.1`).
- **Downstream sync:** whenever schets gets a new version, its dependent repos are updated too. Who they are, current declarations, and the update flow: `.agents/sibling-repos.md` (machine-local, gitignored).

## Artifacts

Specs, plans, reports: `docs/artifacts/features/<feature>/` with `YYYY-MM-DD-<topic>-<type>.md` filenames (suffix `-design`, `-plan`, `-report`). Reviews: `docs/artifacts/reviews/` (flat). Decision records: `docs/artifacts/choices/`. Delegate planning frameworks (superpowers, GSD) to these paths; `docs/superpowers/` or `.planning/` must never land in this repo.
