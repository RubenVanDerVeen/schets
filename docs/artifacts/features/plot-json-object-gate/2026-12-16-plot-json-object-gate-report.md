# Report: plot-JSON object gate (third klad adoption) for schets 0.1.1

- Date: 2026-12-16
- Branch: `fix/plot-json-object-gate` (5 commits ahead of `main` before this report's docs commit; not merged, not pushed, not tagged)
- Plan: [2026-12-16-plot-json-object-gate-plan.md](2026-12-16-plot-json-object-gate-plan.md)
- Design (binding contract): [2026-12-16-plot-json-object-gate-design.md](2026-12-16-plot-json-object-gate-design.md)
- Status: **executed; release tail pending explicit user confirmation.** Both plan tasks landed, the full gate is green (10 files / 343 tests, re-run at close-out), the tarball packs as `schets@0.1.1` (20 files / 40.8 kB, dist + fixtures only, no `src/`, no tests). No merge to `main`, no push, no tag `v0.1.1`, no GitHub release, no `npm publish`, no `npm version` were run; see [Release tail](#release-tail-pending-user-confirmation).

## Summary

The plan closed the gap klad pinned on 2026-12-15: schets 0.1.0 rendered valid-but-non-object plot-fence JSON (`"x"`, `[1,2]`, `5`, `true`) as a silent empty chart, where klad's pre-migration renderer (deleted `src/rich-blocks.ts`, commit `8408e23`) answered the same payloads with the `plot-error` path. Task 1 landed the object-only gate in `renderPlotBlocks`' mount loop, immediately after the peek-parse: a `parsed` flag separates parse success from parse failure (so a parse failure and a literal `null` payload never collide), the payload predicate `parsed === null || typeof parsed !== "object" || Array.isArray(parsed)` (byte-compatible with klad's) routes `null`, arrays and scalars to the existing error pair (`plot-error` class + visible source + `continue`), and object payloads including `{}` keep every current behaviour. Six new tests pin the contract (plot suite 22 -> 28, full suite 337 -> 343), and the decision landed in the choices registry as the third klad adoption.

Task 2 cut the release prep: `package.json` 0.1.0 -> 0.1.1 (canonical source, no other sync targets) and the CHANGELOG roll-up into `## [0.1.1] - 2026-12-16` (both the CI `### Added` bullet with its provenance note and the `### Fixed` bullet, an empty `## [Unreleased]` kept, link refs updated). The structure-review quick-fixes reshaped the choices entry to the registry format (status `active`, template sections, title matching the index row). The release tail (fast-forward merge, push, tag `v0.1.1`, GitHub release, `npm publish`) is deferred behind explicit user confirmation; the ready-to-use release body is prepared in this report. No new module, no API change, no catalog churn beyond CHANGELOG and the choices registry.

Consumer impact, recon-verified per the design doc: hermes-console (`^0.1.0` via the registry) inherits the stricter behaviour (garbage payloads show `plot-error` instead of an empty chart), an intended unification with no test pinning the old behaviour; klad's revisit trigger (bump the `schets` dependency, un-skip the pinned test, drop the CHANGELOG Known-issues entry) fires after publish, as a separate follow-up run.

## Branch and commits

All on `fix/plot-json-object-gate`, created off `main`, oldest first; none pushed:

| Commit | Subject |
| --- | --- |
| `2bbb32b` | docs(plan): add plot-JSON object gate design and plan (orchestrator bootstrap: plan + spec committed; their prose was punctuation-normalized, em-dash to comma/colon/parentheses, because repo pre-commit rule P1 bans U+2014 in staged markdown; no semantic change) |
| `5a66a20` | fix(plot): reject non-object plot JSON with plot-error (Task 1) |
| `4cdc2a1` | chore(release): v0.1.1 (Task 2) |
| `f4f9848` | docs(choices): align plot-JSON gate decision with the registry format (structure-review quick-fix) |
| `cc8b9d0` | docs(choices): match decision title and section placement to sibling entries (structure-review quick-fix) |
| (this commit) | docs: add plot-JSON object gate execution report (close-out) |

## Files changed (diff stats)

Whole branch, `main..HEAD` before this report:

```
 CHANGELOG.md                                                       |  11 +-
 docs/artifacts/choices/2026-12-16-plot-json-object-gate-decision.md |  44 +
 docs/artifacts/choices/index.md                                    |   1 +
 docs/artifacts/features/plot-json-object-gate/...-design.md        | 135 +
 docs/artifacts/features/plot-json-object-gate/...-plan.md          | 258 +
 package.json                                                       |   2 +-
 src/plot.test.ts                                                   |  48 +
 src/plot.ts                                                        |  11 +
 8 files changed, 507 insertions(+), 3 deletions(-)
```

This close-out adds `docs/artifacts/features/plot-json-object-gate/2026-12-16-plot-json-object-gate-report.md` (this file). Substance:

- `src/plot.ts` (+11): the `parsed` flag and the object-only gate with its provenance comment; nothing else. The 3D routing guard, `renderIntoWrap`, the existing error sites and `plot3d.ts` stay byte-identical.
- `src/plot.test.ts` (+48): six cases inside the existing `describe("renderPlotBlocks")`, right after the bad-JSON test: array, JSON string, number, boolean, `null` (pins the previously-accidental path as contract), `{}` (still mounts).
- `package.json`: the version line only, 0.1.0 -> 0.1.1.
- `CHANGELOG.md`: the `[Unreleased]` `### Fixed` entry (Task 1), then the roll-up into `## [0.1.1] - 2026-12-16` (Task 2).
- `docs/artifacts/choices/`: one decision record plus one index row.
- `docs/artifacts/features/plot-json-object-gate/`: the design and plan committed at bootstrap.

## Per-task delivery

| Task | Commit(s) | Delivered | Verification result |
| --- | --- | --- | --- |
| 1. Object gate + tests + CHANGELOG + choices entry | `5a66a20` | the gate in the mount loop, six new tests, the `[Unreleased]` `### Fixed` bullet, `docs/artifacts/choices/2026-12-16-plot-json-object-gate-decision.md` + its index row | TDD red: 4 failed / 24 passed (exactly the array / JSON string / number / boolean cases); then plot suite 28 passed (22 existing + 6 new); full gate 10 files / 343 tests; `npm run build` clean; `stdctl check` 0 fail |
| 2. Release prep: version 0.1.1 + CHANGELOG roll-up | `4cdc2a1` | `package.json` at 0.1.1, `## [0.1.1] - 2026-12-16` CHANGELOG section, updated link refs | full gate 10 files / 343 tests; `npm run build` clean; `npm pack --dry-run` `schets@0.1.1`, 20 files / 40.8 kB, no `src/`, no tests |
| structure-review quick-fixes | `f4f9848`, `cc8b9d0` | choices entry aligned to the registry format: status `active`, `## Choice` / `## Alternatives rejected` / `## Revisit when` sections, title and placement matching the sibling entries, all sentences preserved | reviewer re-check PASS |
| Close-out (this commit) | docs | this report; README/catalog freshness check | close-out re-run: typecheck clean, 343 tests / 10 files, `npm pack --dry-run` `schets@0.1.1` 20 files / 40.8 kB, `stdctl check` 0 fail |

## Standardization review

Structure review ran doc-standardizer + code-standardizer (read-only, concurrent), then a quick-fix round dispatched to one executor, then a reviewer re-check.

- **doc-standardizer, finding 1 (quick-fix, FIXED in `f4f9848`):** the choices status `accepted` is a third undocumented enum value; changed to `active` in the decision file and the index row.
- **doc-standardizer, finding 2 (quick-fix, FIXED in `f4f9848`):** the decision record used `## Context` / `## Decision` / `## Consequences`; reshaped to the repo template `## Choice` / `## Alternatives rejected` / `## Revisit when` with all sentences preserved.
- **doc-standardizer, finding 3 (recommendation, REMAINS):** `AGENTS.md`'s "Last release" line still says v0.1.0; correct until the tag and publish land; update during the release tail (candidate 18 in the ledger below).
- **code-standardizer, finding 1 (quick-fix class, NOT fixed, open recommendation):** the repo has no formatter/linter config (no prettier, eslint or biome). Adopting one is a repo-tooling decision outside the plan's minimal scope (new devDependencies, new config files, a new hook stage); recorded as an open recommendation, deliberately not applied in this run.
- **code-standardizer, finding 2 (recommendation, ACCEPTED as documented):** `renderPlotBlocks` is now roughly 19 cyclomatic against the code-standardization ceiling of 10. The plan's inline gate is the deliberate lazy shortcut; the next extraction seam is named (peek-parse plus payload classification). See ponytail deferrals.
- **Quick-fix rounds:** round 1 fixed the two registry-format findings (`f4f9848`); a re-check found two cosmetic items (decision title and section placement versus the sibling entries), fixed in `cc8b9d0`; round 2 PASS.
- **`stdctl check`:** 0 fail, 1 warn at every commit boundary and at close-out (S3, `.agents/` present at small tier; pre-existing from the scaffold, not introduced by this run; exit 0).

## Documentation updates

This close-out:

- Wrote this execution report (`docs/artifacts/features/plot-json-object-gate/2026-12-16-plot-json-object-gate-report.md`).
- **README freshness: verified accurate, no changes needed**, as the plan pinned ("nothing to update: no new module, no catalog lists changed"). Checked against the branch: the module table's 8 subpaths match the unchanged `package.json` exports map; the install and dependency-model sections are untouched by the change; the render-hosts paragraph's "A failing render degrades to the visible source, no data loss" is now truer with the gate (non-object payloads degrade visibly instead of rendering an empty chart); the versioning section still tells the truth (publishing stays manual and the tag-triggered workflow is still future, so the "manual for 0.1.0" phrasing documents the policy's origin, not a version-bound claim); every referenced path exists (`STANDARDS.md`, `CHANGELOG.md`, `fixtures/grammar.json`); the commands (`npm run typecheck && npx vitest run`, `npm run build`, `npm pack --dry-run`) were re-run at close-out and work as written.
- **Catalogs: nothing to update.** No new module, so every module catalog still agrees: `package.json` exports map unchanged (9 entries: 8 subpaths + `./package.json`), README module list unchanged, `fixtures/grammar.json` corpus untouched. The two catalogs the run did touch were already updated inside the plan: the choices index carries the run's row (Task 1) and `CHANGELOG.md` is rolled up into `## [0.1.1] - 2026-12-16` (Task 2).
- **`AGENTS.md`: not touched.** Its "Last release" line stays v0.1.0 until the tag and publish land (doc-standardizer recommendation 3, ledger candidate 18). Its Artifacts section already describes the generic `docs/artifacts/features/<feature>/` layout this run follows, and its Commands section still matches the working commands.
- **`STANDARDS.md`: not touched.** The layout tree's `docs/artifacts/features/schets/` line is an example, and the "Specs, plans, reviews" section states the generic per-feature convention; the new `plot-json-object-gate/` directory follows it.
- **No PR description:** there is no PR surface for this run; the release tail fast-forwards the branch into `main` (linear history), and the orchestrator stops at this report.
- **No choices entry written by this close-out:** owned by Task 1; see the documenter-step disqualifications in Choices.
- **No version bump by this close-out:** owned by Task 2 (`chore(release): v0.1.1` already landed).

## Verification (verifier output)

All commands run in this repo, as reported by the verifier:

- Baseline, before the branch: `npm run typecheck` clean; `npx vitest run` -> 10 files / 337 tests passed.
- TDD red phase, inside Task 1: `npx vitest run src/plot.test.ts` -> 4 failed / 24 passed; the four failures were exactly the array / JSON string / number / boolean cases, as the plan's Step 2 required.
- After Task 1: `npx vitest run src/plot.test.ts` -> 28 passed (22 existing + 6 new); `npm run typecheck && npx vitest run` -> 10 files / 343 tests; `npm run build` clean; `stdctl check` -> 0 fail, 1 warn (pre-existing S3 `.agents/` at small tier).
- After Task 2: `npm run typecheck && npx vitest run` -> 10 files / 343 tests; `npm run build` clean; `npm pack --dry-run` -> `schets@0.1.1`, 20 files / 40.8 kB, contents `dist/` + `fixtures/grammar.json` + `package.json` + `README.md` + `LICENSE`, no `src/`, no tests; `stdctl check` -> 0 fail, 1 warn.
- Reviewers: Task 1 PASS; Task 2 PASS with one advisory nit (`package-lock.json` root `version` fields still read 0.1.0; no functional impact, `npm ci` tolerates it, the lockfile never enters the tarball); quick-fix round 1 two cosmetic findings (fixed in `cc8b9d0`); quick-fix round 2 PASS.
- Close-out re-run (this session): `npm run typecheck` clean; `npx vitest run` -> 10 files / 343 tests passed; `npm pack --dry-run` -> `schets@0.1.1`, total files 20, package size 40.8 kB; `stdctl check` -> 0 fail, 1 warn, exit 0. One reconciliation: the verifier's summary line said "`dist/` (17 files)"; the pack listing shows 16 `dist/` files (8 modules x `.js` + `.d.ts`) plus 4 top-level files (`README.md`, `LICENSE`, `package.json`, `fixtures/grammar.json`), which is exactly the 20 total files npm reports. The totals match; the 17 was a summary slip.

## Skills loaded

- `release-description`: loaded by this close-out; the v0.1.1 release body below follows its rules (five sections, `None` where empty, single-line paragraphs and bullets, no commit hashes outside Full changelog, no em-dashes, same text character-for-character at every copy site).
- The run material records no other skill loads: the plan tasks executed against the plan/spec's pinned rules and the repo's own enforcement (`stdctl check`, `.githooks/`, `STANDARDS.md`, and the versioning policy the design doc cites from the project-standardization skill's `references/versioning.md`).

## ponytail: deferrals

- `src/plot.ts`, `renderPlotBlocks` complexity (roughly 19 vs the ceiling of 10): the inline gate is the deliberate lazy shortcut (single call site, no helper, no API change). Ceiling: one function owns peek-parse, the gate, routing and error rendering. Upgrade path: extract the peek-parse plus payload classification into a helper when a second consumer appears (the named next seam).
- Formatter/linter toolchain (prettier, eslint or biome): recommended by the code-standardizer, not adopted; a repo-tooling decision outside the plan's minimal scope. Upgrade path: a deliberate tooling run (new devDependencies, config files, a new hook stage).
- `package-lock.json` root `version` fields left at 0.1.0: the canonical source is `package.json` and no other sync targets are declared; `npm ci` tolerates the mismatch and the lockfile never enters the tarball. Upgrade path: the next dependency touch refreshes it incidentally.
- Release tail (merge, push, tag, GitHub release, publish) deferred behind explicit user confirmation: every irreversible step is user-gated by the plan.
- klad follow-up (bump the `schets` dependency, un-skip the pinned test, drop the CHANGELOG Known-issues entry, refresh the stale klad row in `.agents/sibling-repos.md` during that pass) deferred to a separate run after publish, per the design doc's consumer-impact section.

## Unverified items

- The npm registry still serves `schets@0.1.0`; the post-publish verify (`npm view schets version` -> `0.1.1`, `npm view "schets@^0.1" version` -> `0.1.1`) is unrun because the publish is deferred.
- CI has not run on this branch: it was never pushed; all verification is local.
- No `v0.1.1` tag, no GitHub release, no merge into `main` (deferred; see Release tail).
- hermes-console impact is recon-verified (its plot tests are copies of schets' suite; no test pins the old empty-chart behaviour), not suite-verified.
- klad's revisit trigger is unrun (separate follow-up run, out of scope by user instruction).
- Real browser behaviour: the gate is exercised under jsdom with mocks, as the whole suite is.
- The `package-lock.json` root-version mismatch is tolerated per the reviewer's analysis; not re-tested beyond that.

## Approaches considered and rejected

From the design doc's decision narrative:

- A klad-shaped `parsePlotSrc` helper at the peek site: faithful lineage, but a single call site plus an internal result type is indirection without a second consumer. Rejected: the laziest diff wins.
- Unifying all parse sites (peek + `renderIntoWrap` + the plot3d parsers) behind one gated helper: touches `renderIntoWrap`'s signature and the reset-view closure for no behavioural gain. Rejected.
- Short-circuiting parse failure at the peek site: would skip the current `loadFunctionPlot`-first ordering. Rejected; invalid JSON keeps its existing flow (the peek-parse swallows the failure, the 2D path runs, `renderIntoWrap`'s `JSON.parse` throws into the existing catch).

The first two are also recorded in the choices entry's "Alternatives rejected" section, their home per the registry template.

## Defaults taken

1. Inline gate predicate, parse-success flag, and error pair exactly as the spec pinned them; no helper, no API change, no new module, no catalog churn beyond CHANGELOG and the choices registry.
2. Invalid JSON keeps its existing flow: the peek-parse swallows the failure, the 2D path runs, `renderIntoWrap`'s `JSON.parse` throws into the existing catch.
3. Objects including `{}` keep all current behaviour (2D path, 3D routing, unknown-`type` error); no surface smoke test added (the plot3d suite owns surfaces).
4. Patch bump 0.1.0 -> 0.1.1 (no API change), landed as `chore(release): v0.1.1`; the CHANGELOG keeps an empty `## [Unreleased]` and moves both the CI `### Added` bullet (with its provenance note) and the `### Fixed` bullet into `## [0.1.1] - 2026-12-16`.
5. `package-lock.json` left untouched (canonical source is `package.json`, no other sync targets declared; CI runs `npm ci`, which tolerates the root-version mismatch).
6. Release tail deferred to explicit user confirmation: no merge to `main`, no push, no tag `v0.1.1`, no GitHub release, no `npm publish`, no `npm version`.

## Release tail (pending user confirmation)

Every irreversible step is user-gated; the orchestrator stops at this report. Ordered steps:

1. Fast-forward `fix/plot-json-object-gate` into `main` (repo history is linear).
2. Push `main`.
3. Annotated tag `v0.1.1` on the `chore(release)` commit `4cdc2a1`, annotated with the release body below (`git tag -a v0.1.1 --cleanup=verbatim --file <file>`).
4. GitHub release `v0.1.1`, title `schets 0.1.1` (matching the v0.1.0 release title style), body below (`gh release create v0.1.1 --title "schets 0.1.1" --notes-file <file>`).
5. `npm publish --access public` from a clean tree after the suite is green.
6. Registry verify: `npm view schets version` -> `0.1.1`; `npm view "schets@^0.1" version` -> `0.1.1` (klad's range resolves unchanged).
7. Release-tail bookkeeping: update `AGENTS.md`'s "Last release" line to v0.1.1 (doc-standardizer recommendation 3).
8. Offer the klad follow-up run (bump dep, un-skip the pinned test, drop the Known-issues entry; refresh the stale klad row in `.agents/sibling-repos.md` during that pass).

### Release body for schets v0.1.1 (ready to use, per the release-description skill)

Same text, character-for-character, at every copy site (tag annotation and GitHub Release page). Five sections, `None` where empty, single-line paragraphs and bullets, no em-dashes:

````markdown
## Summary

schets 0.1.1 is a patch release with one user-visible fix: plot fences whose JSON is valid but not an object (null, arrays, scalars such as "x", 5, true) now render the visible plot-error path with the source shown, instead of a silent empty chart. The gate is adopted from klad's pre-migration renderer and is the third klad adoption, after multiline $$ math and the frontmatter table. No API changed: the eight subpath exports, the peer ranges and the dependency model are exactly as in 0.1.0, so consumers on ^0.1.0 pick the fix up by refreshing within the range.

## Highlights

- Fixed schets/plot: valid-but-non-object plot-fence JSON (null, arrays, scalars such as "x", 5, true) now shows the plot-error path with the visible source instead of a silent empty chart, matching what klad's pre-migration renderer did with the same payloads.
- Recorded the CI workflow (typecheck and unit tests on push and pull request, plus a marked peer matrix over majors 15 and 18) in the changelog; it landed after the v0.1.0 tag and was already announced in the v0.1.0 release notes, so nothing is lost and nothing is counted twice.

## Install

```bash
npm install schets
```

schets has no runtime dependencies of its own. The peer dependencies are marked (^15.0.0 || ^18.0.0), marked-katex-extension, katex and dompurify. mermaid, function-plot and plotly.js-gl3d-dist-min are not dependencies: the hosts lazy-import them at runtime, so consumers install the ones they actually use and a bundle pays only for the features it ships.

## Breaking changes

None

## Full changelog

- Changelog: [CHANGELOG.md](https://github.com/RubenVanDerVeen/schets/blob/main/CHANGELOG.md), section `## [0.1.1] - 2026-12-16`.
- Compare: [v0.1.0...v0.1.1](https://github.com/RubenVanDerVeen/schets/compare/v0.1.0...v0.1.1).
- Release tag: [v0.1.1](https://github.com/RubenVanDerVeen/schets/releases/tag/v0.1.1).
````

## Dispatch Log

- Task 1: dispatched executor + reviewer (PASS) -> `5a66a20`.
- Task 2: dispatched executor + reviewer (PASS) -> `4cdc2a1`.
- Structure review: doc-standardizer + code-standardizer dispatched (read-only, concurrent).
- Quick-fix round: dispatched to one executor -> `f4f9848` (registry format: status enum + template sections) and `cc8b9d0` (title + section placement versus the sibling entries); reviewer re-check PASS.
- Orchestrator-performed, not delegated: the plan + spec bootstrap commit `2bbb32b` and the em-dash punctuation normalization inside those two files.
- Zero self-implemented plan tasks: both plan tasks were executed by executor subagents.
- Documenter close-out (this session): this report + README/catalog freshness check -> this docs commit.

## Choices

The orchestrator's numbered candidate list for this run, one line each:

1. single inline object gate in `renderPlotBlocks`' mount loop, right after the peek-parse
2. separate `parsed` flag so a parse failure and a literal `null` payload never collide
3. predicate `parsed === null || typeof parsed !== "object" || Array.isArray(parsed)`, byte-compatible with klad
4. error rendering reuses the existing inline pair (`classList.add("plot-error")` + `textContent = src` + `continue`), existing sites left unrefactored
5. parse failure keeps the current 2D fall-through instead of short-circuiting at the peek site
6. object payloads including `{}` keep all current behaviour
7. six new cases inside the existing `describe("renderPlotBlocks")`, right after the bad-JSON test; no plotly-dependent surface test
8. patch bump 0.1.0 to 0.1.1 as `chore(release): v0.1.1`
9. CHANGELOG roll-up keeps an empty `## [Unreleased]`, moves both bullets into `## [0.1.1] - 2026-12-16`, annotates the CI bullet's provenance, updates the link refs
10. third klad adoption recorded as a choices entry in this repo; the 2026-12-09 design doc left unedited
11. choices status value `active` (repo enum) instead of the spec's literal "accepted"
12. decision-record shape `## Choice` / `## Alternatives rejected` / `## Revisit when`, sibling-style title matching the index row text
13. em-dash punctuation normalized in the plan, spec, CHANGELOG and choices text to satisfy repo rule P1 / `stdctl check` G1 (no semantic change)
14. release tail (merge, push, tag, GitHub release, publish) deferred behind explicit user confirmation
15. `package-lock.json` left untouched at 0.1.0 root version
16. formatter/linter toolchain recommended but not adopted in this run
17. `renderPlotBlocks` complexity growth accepted as a documented shortcut, next seam named
18. `AGENTS.md` "Last release" line still v0.1.0 until the release tail runs

### Registry entries

One entry, written and indexed by Task 1 (not re-written by this close-out): [2026-12-16-plot-json-object-gate-decision.md](../../choices/2026-12-16-plot-json-object-gate-decision.md), status `active`, indexed in [docs/artifacts/choices/index.md](../../choices/index.md). It covers candidates 1, 2, 3, 6 and 8 (gate placement after the peek-parse, the parse-success distinction, the byte-compatible predicate, object behaviour including `{}`, and the patch-0.1.1 consequence) plus two of the three rejected approaches (the `parsePlotSrc` helper and the unified parse sites, in its "Alternatives rejected" section).

### Disqualification ledger (candidates deliberately not given their own entries)

- **4, error pair reuse without refactoring:** spec-pinned verbatim ("Error rendering: reuse the exact inline pair... Do not refactor"); faithful execution, the design doc remains the record.
- **5, parse-failure fall-through kept:** spec semantics item 1 pins it (do not short-circuit parse failure at the peek site); the design doc remains the record.
- **7, test placement and no surface test:** plan-pinned test matrix plus the spec's Tests section (surface coverage owned by `plot3d.test.ts`); execution fidelity, not a decision.
- **9, CHANGELOG roll-up shape:** plan-pinned changelog mechanics (Task 2 Step 2); `CHANGELOG.md` is its own record.
- **10, adoption recorded via the registry, design doc unedited:** the registry entry itself is the record; an entry about the entry would be circular.
- **11, status `active`:** registry-format compliance (the index's enum), quick-fix `f4f9848`; the enum lives in the index and the sibling entries.
- **12, decision-record shape:** template compliance with the sibling entries, quick-fixes `f4f9848` + `cc8b9d0`; the sibling entries are the template.
- **13, em-dash normalization:** mechanical punctuation compliance with repo rule P1 / `stdctl check` G1; constrains nothing.
- **14, release tail deferral:** the plan's process gate (every irreversible step user-confirmed); recorded in this report's Release tail section, not a design decision.
- **15, package-lock untouched:** follows the declared canonical source (`package.json`, no sync targets); the advisory nit rides in ponytail deferrals.
- **16, formatter/linter not adopted:** no decision was taken (open recommendation); nothing to register yet.
- **17, complexity accepted:** an execution trade-off inside the plan's pinned inline gate; the named seam rides in ponytail deferrals and the standardization review.
- **18, AGENTS.md "Last release" line:** release-tail bookkeeping, not a decision; deferred with the tail.

### Documenter-step disqualifications

- **Ship-bump: SKIPPED, owned by Task 2.** The version bump and CHANGELOG roll-up already landed as `chore(release): v0.1.1` (commit `4cdc2a1`); the canonical source is already at 0.1.1, so this close-out bumps nothing.
- **Choices entry: SKIPPED, owned by Task 1.** Already written and indexed as `docs/artifacts/choices/2026-12-16-plot-json-object-gate-decision.md` plus its index row; this close-out only enumerates the ledger above.
