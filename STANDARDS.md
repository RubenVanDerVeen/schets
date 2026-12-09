# Project standards

Human-readable summary of the standards this repository follows. Aimed at contributors who do not use an AI coding agent or the `project-standardization` skill.

For the agent-facing operating notes (bootstrap checklist, tier references), see the skill itself. This file is the human contract; the skill is the agent contract.

---

## Stack

Two layers: formal ISO/IEC/IEEE norms and industry conventions.

| Standard / convention   | Applied here? | Used for |
|-------------------------|---------------|----------|
| ISO/IEC/IEEE 26515:2018 | no            | Agile documentation process (no sprint deliverables) |
| ISO/IEC/IEEE 26514:2022 | no            | User-documentation structure (library, no manuals) |
| ISO/IEC/IEEE 29119-3:2021 | no          | Test documentation (the vitest suite is the documentation) |
| ISO/IEC/IEEE 15289:2019 | no            | Lifecycle information items |
| ISO 10007:2017          | yes           | Configuration management: shipped versioned releases, one authoritative source per item |
| ISO 8601                | yes           | `YYYY-MM-DD` filename prefix for time-based records |
| IEEE article format     | no            | Research articles |
| Kebab-case ASCII paths  | yes           | All directory and filenames |
| English structural paths | yes          | Dir names in English; content may be Dutch |
| Conventional Commits 1.0.0 | yes        | Commit messages |
| Conventional Branch 1.1.0 | yes         | Git branch names |
| Keep a Changelog 1.1.0  | yes           | `CHANGELOG.md` format |
| SemVer 2.0.0            | yes           | Version numbers for npm releases |

---

## Naming rules: the floor

### Kebab-case ASCII

Lowercase letters, digits, and hyphens only. No spaces, no underscores, no PascalCase, no non-ASCII characters. Conventional filenames are exempt: `README.md`, `AGENTS.md`, `CLAUDE.md`, `CHANGELOG.md`, `STANDARDS.md`, `LICENSE`, `Makefile`, `Dockerfile`, `package.json`, `package-lock.json`, dotfiles. Everything else is kebab-case. `CLAUDE.md` is a one-line shim that `@import`s `AGENTS.md` for Claude Code, which does not read `AGENTS.md` natively.

### English structural paths

Directory and file names in English. Document content may be Dutch where the deliverable requires it.

### ISO 8601 date prefix

Time-based records start with the date (`2026-12-09-schets-plugin-plan.md`), never `09-12-2026-...` or `plan-2026-12-09.md`. The date must come first so sort-by-filename is chronological.

---

## Commit messages: Conventional Commits 1.0.0

Format: `<type>(<scope>): <description>`. Types: `feat`, `fix`, `docs`, `style`, `refactor`, `perf`, `test`, `build`, `ci`, `chore`, `revert`. Scope is the module or component (`feat(grammar)`), not the discipline.

Agent attribution: every agent-authored commit carries two trailers naming what made the change. `Co-Authored-By: <provider>/<model>` uses the short provider name with canonical model casing (e.g. `zai/GLM-5.3`), never the long registry provider ID. `Agent-Role: <role>` names the pipeline role that executed the change (`planner`, `orchestrator`, `executor`, `reviewer`, `documenter`, `oracle`, `explore`). Never credit a model or role that did not produce the commit. Human-only commits carry no trailers. Trailers come last, after a blank line following the body.

Enforcement: a tracked `commit-msg` hook (`.githooks/commit-msg`) rejects non-conforming subjects. Activate once per clone: `git config core.hooksPath .githooks`. Bypass (emergencies only): `git commit --no-verify`.

---

## Branches: Conventional Branch 1.1.0

Format: `<type>/<description>`, lowercase, hyphens, no underscores or spaces. Trunk branches (`main`) carry no prefix. Spec prefixes: `feat/`, `fix/`, `hotfix/`, `release/`, `chore/`. Extra types mirroring Conventional Commits (`docs/`, `refactor/`, `test/`, `ci/`) are sanctioned. Specification: <https://conventionalbranch.org/>.

---

## Changelog: Keep a Changelog 1.1.0

`CHANGELOG.md` at repo root, grouped by semver version, sections `Added` / `Changed` / `Deprecated` / `Removed` / `Fixed` / `Security`. See `CHANGELOG.md` for the current state.

## Versioning: SemVer 2.0.0

- **Canonical source + sync targets:** declared in `AGENTS.md` -> `### Versioning` (`package.json` `version`, no sync targets).
- **Policy:** SemVer 2.0.0 strict. During 0.x, `0.X+1.0` MAY break; `0.X.Y+1` is backwards-compatible fixes only. After 1.0, standard semver.
- **Bump trigger:** `[Unreleased]` in `CHANGELOG.md` accumulates changes; cutting a version is a deliberate act (rename heading + bump source + tag).

Full bump decision table and release-cut recipe: `references/versioning.md` in the `project-standardization` skill.

---

## Repository layout

```
schets/
├── AGENTS.md                       ← agent context file (auto-loaded)
├── CLAUDE.md                       ← shim that @imports AGENTS.md
├── CHANGELOG.md
├── STANDARDS.md                    ← this file
├── README.md
├── LICENSE
├── package.json / tsconfig.json / vitest.config.ts
├── .githooks/commit-msg            ← Conventional Commits enforcement
├── src/                            ← modules + colocated tests (grammar, render, live, mermaid, plot, plot3d, wikilinks, citations)
├── fixtures/                       ← grammar.json conformance corpus
└── docs/artifacts/features/schets/ ← design + plan + report (process meta-documents)
```

## Source vs generated

One authoritative source per item. `dist/` (tsc output) and `node_modules/` are gitignored build artifacts and never sit next to sources. The note syntax grammar lives exactly once: `src/grammar.ts` is the single authoritative source for the shared regexes and the safe-subset fn compiler; name-compatibility re-exports are allowed, copies are not.

## Specs, plans, reviews

`docs/artifacts/` holds process meta-documents: per-feature specs, plans, and reports under `features/<feature>/` (`YYYY-MM-DD-<topic>-design.md` / `-plan.md` / `-report.md`), a flat review log under `reviews/`, and decision records under `choices/`. Append-only history; a design that changes mid-implementation is edited in place with an `## Amendments` section, never duplicated.

---

## Forbidden patterns

- No `temp/`, `old/`, `archive/` directories. Git history is the archive.
- No secrets in tracked files. `.env`, tokens, passwords stay out of git.
- No PascalCase or spaces in any filename. Rename on import.
- No Diátaxis-style `docs/{tutorials,how-to,reference,explanation}/` as the primary structure.
- No framework imports (Svelte, Tauri) in `src/`; schets stays framework-agnostic.
- No `docs/superpowers/` or `.planning/` directories; planning artefacts redirect to `docs/artifacts/`.

---

## References

- Full standards-stack rationale: research paper <https://portfolio.rvdv-lab.nl/research.html?id=project-standaardenpakket-voor-het-idp-project>
- Conventional Commits 1.0.0: <https://www.conventionalcommits.org/en/v1.0.0/>
- Conventional Branch 1.1.0: <https://conventionalbranch.org/>
- Keep a Changelog 1.1.0: <https://keepachangelog.com/en/1.1.0/>
- SemVer 2.0.0: <https://semver.org/spec/v2.0.0.html>
- ISO 8601 date format: <https://www.iso.org/iso-8601-date-and-time-format.html>
- `AGENTS.md` convention: <https://agents.md>
