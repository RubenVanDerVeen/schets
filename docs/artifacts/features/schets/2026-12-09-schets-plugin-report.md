# Report: build and publish the `schets` note-syntax package

- Date: 2026-12-09
- Branch: `main` (pushed to origin/main; no tags exist yet)
- Plan: [docs/artifacts/features/schets/2026-12-09-schets-plugin-plan.md](2026-12-09-schets-plugin-plan.md)
- Design (binding contract): [docs/artifacts/features/schets/2026-12-09-schets-shared-syntax-design.md](2026-12-09-schets-shared-syntax-design.md)
- Status: **executed; npm publish pending registry auth.** All 8 plan tasks landed (11 commits on `main`), the full gate is green (337 tests / 10 files), CI is green on both marked majors, the tarball contents and the Node-ESM load of all 8 subpaths are verified. `npm publish --access public` was NOT executed and no `v0.1.0` tag exists; see [Pending user steps](#pending-user-steps-npm-publish-blocked).

## Summary

The plan extracted the shared custom note syntax (grammar, renderer, lazy render hosts, live-editor round-trip) from private-console and klad into a new framework-agnostic TypeScript ESM package `schets`, version 0.1.0, with a conformance fixture corpus for the Python PDF mirror, a CI matrix proving the marked 15/18 peer range, a public GitHub remote, and a publish step. Everything up to and including the local-tarball smoke install shipped and is verified. The publish itself is blocked on missing npm credentials: the executor stopped at `npm whoami` (ENEEDAUTH) rather than falling back to a scoped or private name, per the plan's instruction. The remaining user steps are authentication, `npm publish --access public`, the annotated `v0.1.0` tag, the tag push, and a registry smoke install.

Deviation highlights: a between-tasks packaging fix (commit 6e0b695) made `dist/` Node-ESM-loadable and kept tests out of the tarball; the live arm gained a `data-lang` fence-keyword carrier and a chunker atomic-region extension that closes private-console's documented ponytail limitation; DOMPurify's allow-list drops HC's `target` attribute (watch item for the HC migration). Twenty-one deviations are recorded below, three ponytail deferrals ride in the code, and the choices registry ([`docs/artifacts/choices/`](../../choices/index.md)) now holds 15 decision records from this run.

## Task 8 facts (private-console's migration run consumes these verbatim)

**Publish status: NOT published.** `npm publish --access public` was not executed (no npm auth on this machine). The facts below are the resolved values; they go live on the registry the moment the user runs the publish.

1. Published npm name: `schets` (the unscoped name was confirmed FREE at scaffold time: `npm view schets version` → 404; the scoped fallback @rubenvanderveen/schets was NOT needed).
2. Exact version: `0.1.0`.
3. Repo URL: https://github.com/RubenVanDerVeen/schets (public; default branch `main`).
4. Subpath exports list (all 8): `schets/grammar`, `schets/render`, `schets/live`, `schets/mermaid`, `schets/plot`, `schets/plot3d`, `schets/wikilinks`, `schets/citations` (plus `schets/package.json`).

Plus the marked-matrix result: **marked 15 AND marked 18 both green.** The peer range `^15.0.0 || ^18.0.0` holds; no narrowing was needed (verified locally and in CI, see Verification).

## Branch and commits

All commits on `main`, oldest to newest, all pushed to origin/main:

| Commit | Subject |
| --- | --- |
| bf9863d | chore: scaffold schets package repo with plan docs |
| 722a794 | feat(grammar): port shared regexes, curve palette and safe-subset fn compiler |
| 1679cc4 | feat(wikilinks,citations): port pure grammar modules with tests |
| 6df9783 | feat(render): port marked renderer with injectable hooks and unified math fixes |
| 8056920 | feat(hosts): port mermaid, 2D and 3D plot hosts over the shared grammar |
| 43cafea | feat(live): port live-editor round-trip with injected hooks and unified fences |
| 6e0b695 | fix(build): emit Node-loadable ESM without compiled tests (packaging fix between Tasks 6 and 7, not in the plan) |
| b282bc1 | feat(fixtures): grammar conformance corpus, README and package finalization |
| 702214f | chore(ci): test matrix across marked 15 and 18 |
| 1653b93 | chore(ci): bump checkout and setup-node to v7 |
| 7cf4b00 | chore(structure): drop dead scaffold test, kebab-case test name, fix changelog refs |

The final docs commit for this close-out (execution report + choices registry + catalog freshness) lands after 7cf4b00.

## Files changed (whole run, 38 files, 10 821 insertions)

```
.gitattributes                                     |    1 +
.githooks/commit-msg                               |   36 +
.githooks/pre-commit                               |  113 +
.github/workflows/ci.yml                           |   40 +
.gitignore                                         |    3 +
AGENTS.md                                          |   60 +
CHANGELOG.md                                       |   34 +
CLAUDE.md                                          |    3 +
LICENSE                                            |   21 +
README.md                                          |  167 +
STANDARDS.md                                       |  123 +
docs/artifacts/features/schets/...-plan.md         |  687 +
docs/artifacts/features/schets/...-design.md       |  245 +
docs/artifacts/reviews/.gitkeep                    |    0 +
fixtures/grammar.json                              |   88 +
package-lock.json                                  | 3168 +
package.json                                       |   43 +
src/citations.test.ts                              |   95 +
src/citations.ts                                   |   91 +
src/fixtures.test.ts                               |  243 +
src/grammar.test.ts                                |  223 +
src/grammar.ts                                     |  160 +
src/live.test.ts                                   | 1281 +
src/live.ts                                        |  1062 +
src/mermaid.test.ts                                |   99 +
src/mermaid.ts                                     |   140 +
src/plot-render.test.ts                            |   51 +
src/plot.test.ts                                   |  386 +
src/plot.ts                                        |  347 +
src/plot3d.test.ts                                 |  239 +
src/plot3d.ts                                      |  422 +
src/render.test.ts                                 |  535 +
src/render.ts                                      |   395 +
src/wikilinks.test.ts                              |   69 +
src/wikilinks.ts                                   |  122 +
tsconfig.build.json                                |    4 +
tsconfig.json                                      |   15 +
vitest.config.ts                                   |   10 +
```

This close-out adds `docs/artifacts/features/schets/2026-12-09-schets-plugin-report.md`, `docs/artifacts/choices/` (15 entries + index), and small staleness fixes to `AGENTS.md` and `STANDARDS.md`.

## Per-task delivery

| Task | Commit(s) | Delivered | Verification result |
| --- | --- | --- | --- |
| 1. Scaffold repo + adopt plan docs | bf9863d | `package.json` (name `schets` resolved unscoped, version 0.1.0, 8-subpath exports map, peers, dev-only display deps), `tsconfig.json`, `vitest.config.ts`, `LICENSE` (MIT), README stub, CHANGELOG, `AGENTS.md` + `STANDARDS.md` + `CLAUDE.md` shim, `.gitignore`, `.githooks/`, `src/sanity.test.ts`; plan + design docs committed as the repo's initial state | install clean; typecheck + 1 sanity test passed (at the time) |
| 2. Grammar core | 722a794 | `src/grammar.ts` + `src/grammar.test.ts`: `IMG_SIZE_RE`, `SIZE_SUFFIX_RE`, `CITE_RE`, `PURE_AMOUNT_RE`, `CURVE_COLORS`, `escapeHtml`/`escapeAttr`, `compileSurfaceFn`, `rewriteExprToMath`, `FnCompiler` + `safeSubsetCompiler` | typecheck + grammar suite green |
| 3. Pure modules | 1679cc4 | `src/wikilinks.ts` + `src/citations.ts` + tests; `CitedSource` type inlined (was in HC `types.ts`); `CITE_RE` imported from `./grammar`, local twin deleted | typecheck + both suites green |
| 4. Renderer | 6df9783 | `src/render.ts` + `src/render.test.ts`: `createRenderer(opts)` factory (instance-scoped marked + extensions + 500-entry LRU), injectable `resolveImageSrc`, DOMPurify with the design's 9-attribute `ADD_ATTR`, klad's multiline `$$…$$` inline math, `features.frontmatterTable` (default off) | typecheck + render suite green |
| 5. Render hosts | 8056920 | `src/mermaid.ts`, `src/plot.ts`, `src/plot3d.ts` + 4 test files: `watchMermaid`/`watchPlots` plain observers, `applyMermaidTheme(theme)`, 2D/3D routing; `CURVE_COLORS`/`compileSurfaceFn` re-exported from grammar | typecheck + all 4 host suites green |
| 6. Live-editor round-trip | 43cafea | `src/live.ts` + `src/live.test.ts`: `createLiveMarkdown(hooks)` (instance `setNoteDir`, injected `resolveImageSrc`/`isViewerPath`/`viewerKind`), case-insensitive fences, `data-lang` keyword carrier, unified `$$…$$` chip rules + chunker atomic-region extension | typecheck + live suite green |
| (packaging fix, not in plan) | 6e0b695 | `module`/`moduleResolution` → `nodenext`/`nodenext` + explicit `.js` suffixes on every relative import; new `tsconfig.build.json` excluding `src/**/*.test.ts`; vitest excludes `dist/**` | dist became Node-ESM-loadable and test-free; later fully verified (8 subpaths load; tarball has no src/tests) |
| 7. Fixtures + README + package finalization | b282bc1 | `fixtures/grammar.json` (schema v1: imgSize 8, wikilink 7, citation 7, fenceOpen 9, columnsSplit 8, mathAmount 10, plotToken 10, curveColors 10), `src/fixtures.test.ts`, full README, CHANGELOG 0.1.0 entry | `npm run build`: dist = 16 files (8 modules × .js + .d.ts); full suite green |
| 8. CI matrix, remote, publish, smoke | 702214f, 1653b93 | `.github/workflows/ci.yml` (typecheck + unit tests job; marked 15/18 matrix job; `permissions: contents: read`; no secrets; no publish job), CHANGELOG `[Unreleased]` CI entry; actions/checkout and setup-node bumped v4 → v7; remote added, `main` pushed (repo already existed, see deviation 18) | 2 CI runs green (3 jobs); local marked matrix green (15.0.12: 11 files/338 tests; 18.4.1: 11 files/338 tests, pre-structure-fix counts); local-tarball smoke: `SMOKE OK`, all 7 other subpaths import from the installed package; **npm publish + v0.1.0 tag + registry smoke: pending registry auth** |
| (structure quick-fixes) | 7cf4b00 | dead `src/sanity.test.ts` deleted, `src/plot.render.test.ts` → `src/plot-render.test.ts`, CHANGELOG link refs made real URLs, release-logistics line removed from `[Unreleased]` | full gate green: 337 tests / 10 files |
| Close-out (this commit) | (docs) | this report, choices registry (15 entries + index), AGENTS.md + STANDARDS.md freshness fixes | see Verification (re-run at close-out) |

## Verification

Final gate and packaging, as run by the verifier and re-run at close-out (identical results):

- `npm run typecheck && npx vitest run`: **10 test files / 337 tests passed**, exit 0. (11 files / 338 tests before 7cf4b00 deleted the dead scaffold test.)
- `npm run build`: dist = **16 files** (8 modules × `.js` + `.d.ts`).
- `npm pack --dry-run`: **20 files**: `dist/{8 modules}.{js,d.ts}` + `fixtures/grammar.json` + `README.md` + `LICENSE` + `package.json`; **no `src/`, no `*.test.*`**.
- Node ESM load of all 8 subpaths from `dist/`: grammar OK, render OK, live OK, mermaid OK, plot OK, plot3d OK, wikilinks OK, citations OK (re-run at close-out: all 8 import and export non-empty).
- GitHub Actions: 2 runs, all green (3 jobs: typecheck + unit tests, marked 15, marked 18). https://github.com/RubenVanDerVeen/schets/actions
- marked matrix, verified locally: marked@15.0.12 → 11 files / 338 tests passed; marked@18.4.1 → 11 files / 338 tests passed. Peer range `^15.0.0 || ^18.0.0` holds; no narrowing needed.
- Smoke install (local tarball, because the registry publish is blocked): `npm pack` → install the `.tgz` into `/tmp/opencode/schets-smoke` with marked@18, marked-katex-extension, katex, dompurify → the plan's smoke command printed `SMOKE OK` (exit 0); all 7 other subpaths imported OK from the installed package; installed `fixtures/grammar.json` = version 1, 9 sections.
- `stdctl check`: **0 fail, 0 warn** at close-out. (At verification time it reported 1 warn: `docs/artifacts/choices/` did not exist yet; this close-out created it, resolving the warn.)

## Deviations from the plan

All 21, numbered, each with impact and whether a follow-up decision is needed:

1. **`rewriteExprToMath` returns `string`** (raw-string fallback) per the plan's binding Interfaces block, whereas HC's source returns `string | null` with the fallback in the plot.ts caller. Callers behave identically. *Impact:* published API shape differs from the HC source. *Follow-up:* none; registry entry `2026-12-09-rewriteexprtomath-string-return-decision.md`.
2. **escapeHtml/escapeAttr taken from HC `markdown.ts`** per plan (HC's `liveMarkdown.ts` has slightly different copies: quotes not escaped in text; `<`/`>` escaped in attrs). *Impact:* 2 HC live-editor golden strings changed (same DOM semantics), and the live + render arms are now more consistent with each other than in HC. *Follow-up:* private-console's migration must expect those golden-string changes; registry entry `2026-12-09-escape-helpers-single-copy-decision.md`.
3. **The `{N%}` regex pins the SHAPE only**; the `0 < pct <= 100` range guard lives with the render/live consumers (as in HC). So `{450%}` matches `IMG_SIZE_RE` but is rejected downstream. *Impact:* none beyond HC parity. *Follow-up:* none; registry entry `2026-12-09-img-size-shape-only-regex-decision.md`.
4. **Cache tests assert on the sanitize spy instead of the `marked.parse` spy.** HC's module-level `marked.parse` spy could not observe the renderer-scoped `new Marked()` instance. *Impact:* the cache-eviction counts are equivalent and still pin FIFO eviction. *Follow-up:* none.
5. **DOMPurify `ADD_ATTR` is exactly the design's 9-attribute union**, which DROPS HC's `target` attribute (both HC and klad lists contained it; the design's explicit union does not). Raw-HTML `<a target="_blank">` is therefore stripped. *Impact:* behavior watch item for private-console's migration. *Follow-up:* HC migration to confirm no regression; add `target` deliberately (with a test) only if needed; registry entry `2026-12-09-dompurify-addattr-nine-attr-union-decision.md`.
6. **klad's `marked.parse` try/catch → `<pre>` fallback was NOT ported** (the design pins exactly two klad adoptions: multiline `$$` and the frontmatter table). *Impact:* none; design-faithful. *Follow-up:* none.
7. **`watchMermaid` no longer observes `document.documentElement[data-theme]`**; theme reading moved to the caller (`applyMermaidTheme(theme)`), per the plan. *Impact:* the HC adapter must call `applyMermaidTheme(mermaidThemeFor(dataset.theme))` on theme flips; default theme until told otherwise is `default`. *Follow-up:* HC migration task; registry entry `2026-12-09-mermaid-theme-parameter-decision.md`.
8. **Sample clamps kept source-identical**: surface [16,128], line/vector [16,500]. The plan prose said "symmetric [16,500]"; the design doc says "[16,500] for line/vector types", so the source + tests win and the plan prose is loose. *Impact:* none; not a behavioral deviation. *Follow-up:* none.
9. **`mermaid.test.ts` uses the vitest jsdom global document** instead of `new JSDOM(...)` (jsdom ships no types and `package.json` was off-limits in that task); all cases kept. *Impact:* none. *Follow-up:* none.
10. **`plot3d.test.ts`'s plotly mock is explicitly typed**; the source's untyped `vi.hoisted(() => vi.fn(...))` gives `calls: [][]`, which fails tsc under TS 6. Assertions unchanged. *Impact:* none. *Follow-up:* none.
11. **`Block` gained an optional `lang?: string`** (fence keyword's original spelling, attached only when it differs from the canonical spelling). *Impact:* public type widened. *Follow-up:* none; covered by registry entry `2026-12-09-fence-keyword-data-lang-carrier-decision.md`.
12. **The serializer reads one extra attribute `data-lang` on fence host blocks** (the fence keyword is not part of the body on `data-src`, so a byte-identical round-trip of `` ```MERMAID `` is impossible without a carrier). Content carriers (`data-src` / `data-file-src` / `data-latex`) are unchanged; the serializer still never descends into mounted children. The RENDER arm does not emit `data-lang`, which is harmless because the render arm is one-way and never feeds `htmlToMarkdown` (its output has no `data-kind` either, so it never took the host branch in HC either). README documents `data-lang`. *Impact:* one extra attribute per fence block in live-editor DOM; HC migration watch item. *Follow-up:* none needed; registry entry as deviation 11.
13. **The live `$$…$$` chip rules now equal the render arm's / klad's** (trim branch + pure-amount guard + "closing `$$` not followed by a digit" guard). The chunker gained an atomic-region extension so a `$$…$$` chip survives a blank line; this closes HC's own documented ponytail limitation. *Impact:* HC live-editor chip tests may need updating at migration. *Follow-up:* HC migration; registry entry `2026-12-09-live-math-chip-atomic-region-decision.md`.
14. **HC's fixture-note test used a fixture file that does not exist in schets**, so it was ported as an inline `FIXTURE_NOTE` with the same assertion (fixture breadth reduced, mechanism coverage preserved). *Impact:* minor test-coverage shape. *Follow-up:* optional: add a real fixture note if one ever exists in this repo.
15. **Packaging fix between Tasks 6 and 7 (commit 6e0b695, NOT in the plan):** two real defects found by the Task 4 reviewer were fixed. (a) `moduleResolution: bundler` emitted extensionless relative imports, so `dist/` was NOT Node-ESM-loadable (only `grammar.js` loaded) → every source relative import now carries an explicit `.js` suffix and tsconfig moved to module/moduleResolution `nodenext`/`nodenext`. (b) `include: ["src"]` compiled `*.test.ts` into `dist/`, so tests would have shipped in the tarball → a new `tsconfig.build.json` excludes `src/**/*.test.ts` and `npm run build` uses it, while `npm run typecheck` still covers the tests. `vitest.config.ts` now explicitly excludes `dist/**` (vitest 4's defaults do not). *Impact:* the package actually works when installed and ships no tests; this is what made the smoke install meaningful. *Follow-up:* none; registry entry `2026-12-09-node-loadable-test-free-dist-decision.md`.
16. **`src/render.ts` and `src/live.ts` do not export their fence-open / columns-split regexes**, so `src/fixtures.test.ts` asserts those two corpus sections against the RENDERER's real output (host div class `mermaid`/`plot`/`md-columns`, and `md-col` div count) plus a live-arm cross-check, instead of forking a pattern into the test. The corpus's contract is token-level behavior, so this pins the tokenizer→renderer wiring as well. *Impact:* the public API stays minimal; the corpus doubles as an integration pin. *Follow-up:* none; registry entry `2026-12-09-fixture-corpus-schema-v1-decision.md`.
17. **Fixture corpus key for a wikilink heading is `head` (schema v1) while the module's field is `heading`**; the test maps `wl.heading` against `c.head`. *Impact:* none; schema v1 is the published contract. *Follow-up:* none (same registry entry as deviation 16).
18. **The GitHub repo already existed (public, empty) when Task 8 ran**, so `gh repo create --source=. --push` was replaced by `git remote add origin <url>` + `git push -u origin main`. *Impact:* none; same end state. *Follow-up:* none.
19. **A second CI commit (1653b93) bumped actions/checkout and actions/setup-node from v4 to v7** after the first run flagged the v4 majors as targeting deprecated Node 20. *Impact:* CI green without deprecation annotations. *Follow-up:* none.
20. **Structure review: 4 quick-fixes in 7cf4b00**: deleted the dead `src/sanity.test.ts` scaffold test (which is why the suite is 337 tests / 10 files rather than 338/11), renamed `src/plot.render.test.ts` → `src/plot-render.test.ts` (kebab-case floor), and fixed CHANGELOG's dead link refs to real GitHub URLs. *Impact:* suite count change + standards compliance. *Follow-up:* none.
21. **Known trailer defect (not fixed, main is pushed):** commits 722a794, 1679cc4, 8056920, 6df9783, 43cafea have a blank line between `Co-Authored-By:` and `Agent-Role:`, so git's trailer parser only recognizes `Agent-Role` and GitHub co-author attribution is lost on those 5. Not rewritten (main is already pushed; no force-push). The correct contiguous trailer block is used from 702214f onward. *Impact:* attribution cosmetics in git history only. *Follow-up:* none; record only (this entry).

## ponytail: deferrals

Carried in the code (greppable):

- `src/plot3d.ts`: `import("plotly.js-gl3d-dist-min" as string)` - plotly.js-gl3d-dist-min ships no types; the assertion makes TS skip module resolution while the emitted JS keeps the literal specifier for bundlers. *Ceiling:* untyped plotly surface. *Upgrade path:* add `@types/plotly.js-gl3d-dist-min` if one appears.
- `src/live.ts`: `data-lang` carrier. *Ceiling:* one extra attribute per fence block. *Upgrade path:* reuse the same carrier in the render arm, whose DOMPurify ADD_ATTR union would then need `data-lang`.
- `src/live.ts`: chip look-ahead is O(lines) per blank line inside an open chip → quadratic worst case on a pathological note; fine for note-sized input.

## Unverified items

- Real browser behaviour: contenteditable editing, live mermaid/plot widget mounting, real plotly.js-gl3d WebGL mounting - exercised only under jsdom with mocks, never in a browser.
- Registry smoke install (`npm install schets@0.1.0`) - pending publish.
- Python mirror parity (private-console's `tests/test_pdf_render_grammar.py` against `schets/fixtures/grammar.json`) - belongs to private-console's migration plan, not executable here.
- CI runs were verified green via `gh run list`; the deprecation annotation text from the v4 run could not be re-read from the API.

## Pending user steps (npm publish blocked)

`npm publish --access public` was NOT executed: the machine has no npm auth (`npm whoami` → ENEEDAUTH; no `~/.npmrc`, no `NPM_TOKEN` env). Per the plan's instruction, the executor stopped rather than falling back to a private scope or a scoped name. Consequently: NO `v0.1.0` git tag exists (local and remote tag lists are empty) and the registry smoke (`npm install schets@0.1.0`) is NOT yet proven - only the local-tarball smoke is. Exact remaining steps:

```bash
npm login   # or set NPM_TOKEN + //registry.npmjs.org/:_authToken=
cd /home/ruben/projects/Tools/schets && npm publish --access public
git tag -a v0.1.0 -m "schets 0.1.0: shared note syntax extracted from private-console and klad"
git push origin main --tags
# then registry smoke: npm install schets@0.1.0 in a clean dir
```

Also note: AGENTS.md says a tag push triggers CI, but the CI workflow has NO publish job (publishing stays manual for 0.1.0 by design), so the tag is a release marker only.

## Approaches considered and rejected

- Scoped npm fallback `@rubenvanderveen/schets` - rejected, the unscoped name was free.
- Declaring mermaid/function-plot/plotly as optionalDependencies - rejected: npm auto-installs them into every consumer; they stay devDependencies + lazy runtime dynamic imports.
- A per-host compiler-injection seam - rejected by design: the FnCompiler seam lives once in `schets/grammar` so a matrium swap happens globally (one-grammar constraint).
- Tag-triggered npm publish workflow - deferred until repeat releases justify the npm-token plumbing; publishing stays manual for 0.1.0.
- Forcing the plan's "[16,500] symmetric clamp" wording over the source's surface [16,128] - rejected: the source + its tests pin 128, and the design doc scopes [16,500] to line/vector types.
- Narrowing the marked peer range - rejected: both marked 15 and 18 pass, so `^15.0.0 || ^18.0.0` stands.

## Migration notes for private-console

The four Task 8 facts above (name, version, repo URL, subpath list) are the values the HC migration consumes verbatim; the marked-matrix result (15 AND 18 both green) means HC can stay on its current marked major through the migration. Two behavior risks the HC team should watch:

1. **The dropped `target` attribute** (deviation 5): DOMPurify's ADD_ATTR is the design's 9-attribute union; raw-HTML `<a target="_blank">` links are stripped in schets' render output where HC's were kept. If HC needs it back, add it to the union deliberately with a test.
2. **The `data-lang` carrier in the live arm** (deviations 11, 12): the live serializer reads one extra attribute on fence host blocks to round-trip case-insensitive fence keywords byte-identically. HC's adapter DOM flows through the same serializer contract, so its editor host blocks now carry (and must not strip) `data-lang`.

See also deviations 2 (two live-editor golden strings change, same DOM semantics), 7 (the HC adapter must call `applyMermaidTheme(mermaidThemeFor(dataset.theme))` on theme flips), and 13 (live `$$…$$` chip rules now match the render arm's; HC's chip tests may need updating).

## Standardization review

- **Task 4 reviewer findings (code audit):** two packaging defects - dist not Node-ESM-loadable under `moduleResolution: bundler`, and `*.test.ts` compiled into `dist/`. Both **fixed** in 6e0b695 (deviation 15).
- **Structure review:** 4 quick-fixes **fixed** in 7cf4b00 (dead scaffold test, kebab-case test filename, CHANGELOG link refs, release-logistics line removed from `[Unreleased]`) (deviation 20).
- **Trailer defect on 5 early commits: remains** (blank line between `Co-Authored-By:` and `Agent-Role:` on 722a794, 1679cc4, 8056920, 6df9783, 43cafea; GitHub co-author attribution lost there). Not rewritten: main is pushed, no force-push (deviation 21). Correct contiguous block from 702214f onward; this close-out's commit uses it too.
- **`stdctl check`:** 0 fail, 0 warn at close-out. The 1 warn from verification time (`docs/artifacts/choices/` missing) is **fixed** by this close-out creating the registry.
- **Catalog agreement (module set):** `package.json` exports map, README Modules table, CHANGELOG 0.1.0 entry, and STANDARDS.md repo layout all enumerate the same 8 subpaths (grammar, render, live, mermaid, plot, plot3d, wikilinks, citations); no disagreement. AGENTS.md deliberately does not enumerate modules (its "Adding features" section makes the exports map + README the module catalogs), so there is nothing to disagree with.
- **README freshness:** verified against the branch (module table, dependency model, frontmatterTable default, `data-lang` documentation, sanitising paragraph, versioning section all match the shipped code and package.json). No changes needed.

## Documentation updates

This close-out:

- Wrote this execution report (`docs/artifacts/features/schets/2026-12-09-schets-plugin-report.md`).
- Created `docs/artifacts/choices/` with 15 decision records + `index.md` (see Choices below), resolving the standing `stdctl check` warn.
- `AGENTS.md`: two staleness fixes the run created - the repo remote note now says the remote landed in Task 8 (it said "remote lands with plan Task 8"), and the release line now says 0.1.0 is built and CI-green with `npm publish` pending registry auth (it said "0.1.0 is plan Task 8").
- `STANDARDS.md`: the repo-layout comment for `docs/artifacts/features/schets/` now lists design + plan + report (the report lands with this commit).
- `README.md`: verified accurate, no changes (one line per the freshness check: install/module/quick-start/versioning claims all match the shipped package).
- `CHANGELOG.md`: verified, no changes. `## [0.1.0] - 2026-12-09` lists all 8 modules accurately. `## [Unreleased]` is clean: exactly one accurate entry (the CI workflow, added by 702214f after the 0.1.0 entry was finalized), no release-logistics lines (removed in 7cf4b00), real link refs at the bottom. One note for tag time: when `v0.1.0` is cut at or after current HEAD, the CI entry in `[Unreleased]` is de facto part of the release; whoever cuts the tag may fold it into `[0.1.0]` or leave it as the first post-0.1.0 entry. Left as-is per the close-out instruction not to rewrite the 0.1.0 section.
- No version bump: `package.json` stays 0.1.0 (canonical source, already at target) and the CHANGELOG 0.1.0 entry is already dated; the release commit/tag is the user's step (publish is blocked).
- No PR description: the work landed directly on `main` and the orchestrator pushes; there is no PR surface for this run.

## Skills loaded

- `project-standardization` (small tier): pinned by plan Task 1 for the scaffold (AGENTS.md + STANDARDS.md + hooks), and loaded by this close-out for the artifacts/choices conventions and the versioning rules.
- `verification-before-completion`: loaded at close-out; the final gates (typecheck, vitest, build, pack dry-run, Node-ESM load, stdctl) were re-run before any green claim in this report.
- The executed code carries ponytail-style deferral comments (three, listed under deferrals); the run material records no other skill loads.

## Dispatch Log

Reconstructed from the commit list and the orchestrator's run notes:

1. Task 1 (scaffold) → executor → bf9863d.
2. Task 2 (grammar) → executor → 722a794.
3. Task 3 (wikilinks/citations) → executor → 1679cc4.
4. Task 4 (renderer) → executor → 6df9783.
5. Task 5 (hosts) → executor → 8056920.
6. Task 6 (live round-trip) → executor → 43cafea.
7. Task 4 reviewer findings (two packaging defects) → packaging fix between Tasks 6 and 7 → 6e0b695.
8. Task 7 (fixtures, README, package finalization) → executor → b282bc1.
9. Task 8 step 1 (CI workflow + CHANGELOG) → executor → 702214f; remote added + `main` pushed (repo pre-existed, deviation 18).
10. Task 8 CI deprecation fix → 1653b93.
11. Structure review quick-fixes → 7cf4b00.
12. Task 8 step 3 (publish + tag): **stopped** at `npm whoami` (ENEEDAUTH, no credentials) per the plan's no-fallback instruction; no publish, no tag. Step 4 smoke ran against the local tarball instead: `SMOKE OK`.
13. Documenter close-out (this session): report + choices registry + catalog freshness → the docs commit that carries this report.

## Choices

The orchestrator's numbered candidate list, verbatim (the choices input for this close-out):

1. npm package name `schets` (unscoped, confirmed free).
2. Small-tier project standardization scaffold (AGENTS.md + STANDARDS.md + CLAUDE.md shim).
3. `moduleResolution: nodenext` + explicit `.js` suffixes on all relative imports (Node-ESM-loadable dist).
4. Separate tsconfig.build.json excluding `src/**/*.test.ts`; typecheck keeps covering tests.
5. `watchMermaid`/`watchPlots` as plain `(node) => {destroy}` MutationObserver functions (Svelte-action shaped, no Svelte dependency).
6. `applyMermaidTheme(theme)` takes the theme as a parameter; document-theme reading moves to the consumer.
7. `safeSubsetCompiler` wraps `compileSurfaceFn` and maps to a `(...vals) => number` closure; it is the single default implementation of the `FnCompiler` seam.
8. `rewriteExprToMath` returns a string (raw fallback) rather than `string | null`.
9. Escape helpers taken from HC's markdown.ts (one copy) for both the render and live arms.
10. `{N%}` shape pinned in the regex; the 0<pct<=100 range guard stays consumer-side.
11. The render arm's citation tokenizer derives its anchored form from `CITE_RE.source` (one pattern, two flag forms).
12. `frontmatterTable` defaults OFF (klad-only adoption).
13. DOMPurify ADD_ATTR = exactly the design's 9-attribute union (HC's `target` dropped).
14. klad's `marked.parse` → `<pre>` fallback NOT adopted (design pins exactly two klad adoptions).
15. Multiline `$$…$$` inline math adopted from klad on both the render and live arms.
16. Fence detection case-insensitive on both arms; the live arm round-trips the keyword via a `data-lang` attribute.
17. `data-lang` added as an optional `Block.lang` field, attached only when the spelling differs from canonical.
18. The live `$$…$$` chip rules aligned with the render arm, plus a chunker atomic-region extension for chips spanning blank lines.
19. `src/render.ts` and `src/live.ts` expose only their public API; the fixture corpus asserts fence-open/columns-split through the renderer's real output instead of exporting internal regexes.
20. Fixture corpus schema v1 with 8 case sections + curveColors (9 sections total in the file), each 5–10 cases, negative cases included.
21. `curves` fixture section asserts deep equality with `CURVE_COLORS`.
22. CI = one typecheck+test job plus a marked 15/18 matrix job, `permissions: contents: read`, no secrets, no publish job.
23. actions/checkout and actions/setup-node bumped to v7 after the v4 majors were flagged as deprecated-Node-20.
24. The GitHub remote was added and main pushed, instead of `gh repo create --source=. --push` (the repo already existed).
25. The npm publish is gated on registry auth; no private-scope or scoped-name fallback was taken, and no tag was cut.
26. Structure-review quick-fixes: dead scaffold test deleted, `plot.render.test.ts` renamed to `plot-render.test.ts`, CHANGELOG link refs made real URLs, release-logistics line removed from `[Unreleased]`.
27. The 5 early commits keep the non-contiguous trailer block (already pushed, not rewritten); all later commits use the correct contiguous block.
28. Version stays 0.1.0 (canonical source package.json; no bump beyond the initial release).

### Registry entries written

Fifteen entries under `docs/artifacts/choices/` (all status `active`, date 2026-12-09), indexed in `docs/artifacts/choices/index.md`:

| Candidates covered | Entry |
| --- | --- |
| 1 | [2026-12-09-npm-name-schets-unscoped-decision.md](../../choices/2026-12-09-npm-name-schets-unscoped-decision.md) |
| 2 | [2026-12-09-small-tier-scaffold-decision.md](../../choices/2026-12-09-small-tier-scaffold-decision.md) |
| 3, 4 | [2026-12-09-node-loadable-test-free-dist-decision.md](../../choices/2026-12-09-node-loadable-test-free-dist-decision.md) |
| 5 | [2026-12-09-plain-observer-watchers-decision.md](../../choices/2026-12-09-plain-observer-watchers-decision.md) |
| 6 | [2026-12-09-mermaid-theme-parameter-decision.md](../../choices/2026-12-09-mermaid-theme-parameter-decision.md) |
| 7 | [2026-12-09-one-grammar-fncompiler-seam-decision.md](../../choices/2026-12-09-one-grammar-fncompiler-seam-decision.md) |
| 8 | [2026-12-09-rewriteexprtomath-string-return-decision.md](../../choices/2026-12-09-rewriteexprtomath-string-return-decision.md) |
| 9 | [2026-12-09-escape-helpers-single-copy-decision.md](../../choices/2026-12-09-escape-helpers-single-copy-decision.md) |
| 10 | [2026-12-09-img-size-shape-only-regex-decision.md](../../choices/2026-12-09-img-size-shape-only-regex-decision.md) |
| 13 | [2026-12-09-dompurify-addattr-nine-attr-union-decision.md](../../choices/2026-12-09-dompurify-addattr-nine-attr-union-decision.md) |
| 18 | [2026-12-09-live-math-chip-atomic-region-decision.md](../../choices/2026-12-09-live-math-chip-atomic-region-decision.md) |
| 16, 17 | [2026-12-09-fence-keyword-data-lang-carrier-decision.md](../../choices/2026-12-09-fence-keyword-data-lang-carrier-decision.md) |
| 19, 20, 21 | [2026-12-09-fixture-corpus-schema-v1-decision.md](../../choices/2026-12-09-fixture-corpus-schema-v1-decision.md) |
| 25 | [2026-12-09-publish-gated-on-registry-auth-decision.md](../../choices/2026-12-09-publish-gated-on-registry-auth-decision.md) |
| (rejected approach: optionalDependencies) | [2026-12-09-lazy-display-deps-decision.md](../../choices/2026-12-09-lazy-display-deps-decision.md) |

The other rejected approaches (scoped fallback, per-host compiler injection, tag-triggered publish, clamp wording, peer-range narrowing) are recorded as Alternatives-rejected lines inside the entries above, which is their home per the registry template.

### Disqualification ledger (candidates deliberately not given entries)

- **11, citation anchored form from `CITE_RE.source`:** design-pinned verbatim (API sketch: one pattern, two flag forms); the run executed it faithfully and the design remains the record.
- **12, `frontmatterTable` defaults OFF:** design-pinned ("klad-only feature, default off"); README documents it; no run decision to record.
- **14, klad's `<pre>` fallback not adopted:** design pins exactly two klad adoptions; faithful execution, recorded as deviation 6.
- **15, multiline `$$…$$` adopted:** design behavior-unification 1, faithfully executed; recorded in deviations 13 and in the atomic-region entry's context.
- **22, CI shape (permissions, matrix, no secrets, no publish job):** CI plumbing; the durable constraint (no publish job, manual publish for 0.1.0) lives in the publish-gated entry, and the matrix is a verification result, not a choice.
- **23, actions/checkout and setup-node bumped to v7:** mechanical dependency bump after the v4 majors were flagged as deprecated-Node-20; constrains nothing.
- **24, remote added and main pushed instead of `gh repo create`:** one-off logistics because the GitHub repo pre-existed; deviation 18 records it.
- **26, structure-review quick-fixes:** mechanical corrections (dead test deleted, kebab-case rename, real CHANGELOG refs); constrain nothing.
- **27, the 5 early commits keep the non-contiguous trailer block:** git-history cosmetics; the trailer rule itself lives in STANDARDS.md, and deviation 21 records the defect and the no-force-push call.
- **28, version stays 0.1.0:** the plan's target, already reached in the canonical source; not a choice.
- **Rejected approach "[16,500] symmetric clamp" wording over source:** not a decision, a plan-prose reconciliation; the source + tests pin the clamps and the design scopes [16,500] to line/vector (deviation 8).
- **Rejected approach "narrowing the marked peer range":** a verification outcome (both majors green), not a choice; the peer range is design-pinned and CI now enforces it.
- **Carried constraints (citation/wikilink Python-twin byte-compatibility, 3D sample-clamp parity):** already recorded where they are authoritative and auto-loaded (AGENTS.md Critical conventions, design Carried constraints); re-recording them here would only duplicate.
