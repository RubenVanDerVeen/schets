# Design: plot-JSON object gate (third klad adoption)

- **Date:** 2026-12-16
- **Status:** Approved: semantics user-pinned downstream in klad (decision record of 2026-12-15); this design records them as schets' contract.
- **Scope:** `src/plot.ts` mount-loop gate, tests, CHANGELOG, version 0.1.1, release. No API change.
- **Plan:** `2026-12-16-plot-json-object-gate-plan.md` (same directory).

## Problem

schets 0.1.0 renders valid-but-non-object plot-fence JSON (`"x"`, `[1,2]`, `5`, `true`) as a **silent empty chart**. klad's pre-migration renderer answered the same payloads with the `plot-error` path (error class + visible source). klad pins the gap as a skipped test and a decision record; the fix belongs in this repo.

## Binding context

- **klad decision** (`~/projects/Tools/klad/docs/artifacts/choices/2026-12-15-schets-plot-object-gate-gap-decision.md`): schets 0.1.0 renders valid-but-non-object plot-fence JSON as an empty chart; klad's pre-migration renderer answered with `plot-error` + visible source. Gap pinned, never patched klad-side; "the object gate itself belongs in the schets repo (a separate run, new version), after which klad bumps the `schets` dependency and un-skips the test." Revisit trigger: "schets ships an object-only gate for plot-fence JSON: bump `schets` in `package.json`, un-skip the pinned test, and drop the Known-issues CHANGELOG entry."
- **klad's original gate** (deleted `src/rich-blocks.ts`, commit `8408e23`): the adoption target, byte-accurate reference:

  ```ts
  export function parsePlotSrc(src: string): PlotPlan {
    try {
      const parsed = JSON.parse(src) as unknown;
      if (parsed === null || typeof parsed !== "object" || Array.isArray(parsed)) return { ok: false };
      return { ok: true, opts: parsed as FunctionPlotOptions };
    } catch {
      return { ok: false };
    }
  }
  ```

- **klad's pinned test** (`src/__tests__/plot.test.ts`, skipped): payload `[1,2]`, expects `plot-error` on the host after `renderPlotBlocks`.
- **schets design doc** (`docs/artifacts/features/schets/2026-12-09-schets-shared-syntax-design.md`, lines 87–89): klad's `render.ts`/`rich-blocks.ts` are divergence references, not port targets, **except two adoptions** (multiline `$$`, frontmatter-table). This gate is the **third adoption**; it is recorded as a choices entry in this repo. The 2026-12-09 design doc itself is a binding contract and stays **unedited**: the choices entry extends its adoptions list; it does not rewrite the contract.

## Semantics (exact contract)

Input: the `data-src` (or `textContent` fallback) of a `div.plot` host.

1. **Invalid JSON** → existing error path. **Unchanged**, including its flow: the peek-parse swallows the failure, the 2D path runs, `renderIntoWrap`'s `JSON.parse` throws, the mount-loop catch renders the error. Do **not** short-circuit parse failure at the peek site (that would skip the current `loadFunctionPlot`-first ordering).
2. **Parses to `null`, an array, or a non-object scalar** (string / number / boolean) → the **same error path**: `node.classList.add("plot-error"); node.textContent = src;` and skip further rendering. New behavior, identical in class and source visibility to invalid JSON today.
   - `null` already lands on the error path in 0.1.0, by accident (`opts.data` throws a `TypeError` on null inside `renderIntoWrap`). The gate makes it intentional and identical in observable outcome; no test pins the accident.
3. **Parses to an object** (including `{}`, `{"fn": ...}`, `{"type": "surface" | "line" | "vector", ...}`) → all current behavior unchanged: 2D function-plot path, 3D routing, unknown-`type` error.

**Gate predicate** (byte-compatible with klad's):

```ts
parsed === null || typeof parsed !== "object" || Array.isArray(parsed)
```

**Coverage:** `watchPlots` → `schedulePlots` → `renderPlotBlocks` (structural convergence, single gate site inherits to both entry points). The 3D peek-parse must never reach routing with a non-object: arrays today pass the `typeof peek === "object"` routing guard (their `.type` is `undefined`, so they fall to 2D); the gate rejects them before the guard.

## Design

**Chosen: one gate in the `renderPlotBlocks` mount loop, immediately after the peek-parse**, distinguishing parse-success from parse-failure (a parse-failure `null` and a literal `null` payload must not collide):

```ts
    let peek: unknown;
    let parsed = false;
    try {
      peek = JSON.parse(src);
      parsed = true;
    } catch {
      peek = null;
    }
    // Object-only gate (third klad adoption): plot JSON that parses to null,
    // an array, or a scalar is a payload error, same path as invalid JSON,
    // never a silent empty chart.
    if (parsed && (peek === null || typeof peek !== "object" || Array.isArray(peek))) {
      node.classList.add("plot-error");
      node.textContent = src;
      continue;
    }
```

(Variable names are the executor's; the semantics (parse-success flag, predicate, error pair, `continue`) are binding.)

**Why not the alternatives:**

- *klad-shaped `parsePlotSrc` helper at the peek site*: faithful lineage, but a single call site plus an internal result type is indirection without a second consumer. Rejected (laziest diff wins).
- *Unify all parse sites (peek + `renderIntoWrap` + plot3d parsers) behind one gated helper*: touches `renderIntoWrap`'s signature and the reset-view closure, violating the byte-identical chrome requirement. Rejected.

**No second gate needed:**

- `renderIntoWrap` (`src/plot.ts:171`) only ever receives payloads that passed the gate (objects) or failed the peek-parse (invalid JSON → its `JSON.parse` throws → existing catch → error path).
- `plot3d.ts` parse sites are unreachable with non-objects: routing requires a non-null object with a `type` discriminator, and `parseSurfaceOptions`/`parseLineOptions`/`parseVectorOptions` already do their own domain validation (unchanged).

**Error rendering:** reuse the exact inline pair (`classList.add("plot-error")` + `textContent = src` + `continue`), verbatim as the two existing sites. Do not refactor the existing sites into a helper in this change.

## Byte-identical (touch nothing else)

- `data-rendered` stamping order, `isConnected` detached-node guards, `parseSurfaceOptions` and sibling domain validation, colors (`CURVE_COLORS`), chrome, legend behavior, reset-view re-mount path, lazy-load strategy (`loadFunctionPlot` still runs only on the 2D path).
- No API changes: no new exports, no signature changes, no new module. Module catalogs (`package.json` `exports`, README module list, `fixtures/grammar.json` corpus) untouched: nothing new to catalog.
- The 2026-12-09 design doc stays unedited (see Binding context).

## Tests (`src/plot.test.ts`)

New cases in the existing `renderPlotBlocks` describe, mirroring the bad-JSON test harness (`plotDiv` + `fnPlotMock`):

| payload (`data-src`) | expectation |
| --- | --- |
| `[1,2]` | `plot-error` class, `textContent === "[1,2]"`, `fnPlotMock` not called, byte-parity with klad's pinned test |
| `"x"` (JSON string, quoted) | `plot-error` + source visible |
| `5` | `plot-error` + source visible |
| `true` | `plot-error` + source visible |
| `null` | `plot-error` + source visible (pins the previously-accidental behavior as contract) |
| `{}` | mounts: `data-rendered` stamped, `fnPlotMock` called, no `plot-error` |

3D routing unaffected is pinned by the existing `plot3d.test.ts` suite staying green (unknown `type` → `plot-error`, surface/line/vector mounts). A surface-payload smoke test in `plot.test.ts` is optional and only if it fits the existing mock harness without pulling plotly; otherwise skip it; plot3d tests own that surface.

Baseline: 10 files / 337 tests green; after: 337 + ~6 new, all green.

## Changelog + version

- `[Unreleased]` gains a `### Fixed` entry (pinned text in the plan).
- Version `0.1.0` → `0.1.1` in `package.json` (canonical source, only sync target) in a `chore(release): v0.1.1` commit that also rolls the changelog: `## [0.1.1] - 2026-12-16` with the Fixed entry **and** the existing CI `### Added` bullet (it never sat in a released CHANGELOG section; annotate its provenance so it is not double-counted against the v0.1.0 GitHub release notes that already announced it), plus `[Unreleased]`/`[0.1.1]` link-ref updates.
- **Patch bump per policy** (`references/versioning.md` in the project-standardization skill; AGENTS.md §Versioning): 0.x fix-only correction, no API change. klad's `^0.1.0` range admits 0.1.1 with no klad-side range change.

## Choices entry

`docs/artifacts/choices/2026-12-16-plot-json-object-gate-decision.md` (matching the `YYYY-MM-DD-<slug>-decision.md` convention of the 15 existing entries) + a row in `docs/artifacts/choices/index.md`. Records: third klad adoption (after multiline `$$` and frontmatter-table from the 2026-12-09 design), the predicate, the klad gap decision it resolves, and klad's revisit trigger (bump dep, un-skip, drop Known-issues). Status: accepted.

## Consumer impact (verified by recon, not assumed)

- **hermes-console** (`^0.1.0` via npm registry): garbage payloads now show `plot-error` instead of an empty chart. Intended unification. Its plot tests are copies of schets' suite; **no test pins the old empty-chart behavior**, nothing breaks. Lockfile refresh happens on its next update pass.
- **klad** (`^0.1.0`): its revisit trigger fires after publish: bump dep, refresh lockfile, un-skip the pinned test, drop the CHANGELOG Known-issues entry. **Separate follow-up run, out of scope here** (user instruction); offered at the end.
- `.agents/sibling-repos.md`'s klad row is stale (says klad doesn't declare schets; it does, `^0.1.0`), refresh that row during the klad follow-up pass, not here.

## Release (every push/tag/publish gated on explicit user confirmation)

Order per `.agents/sibling-repos.md` release policy, stopping at every irreversible step for confirmation: suite green → version bump + CHANGELOG roll-up (in-plan, `chore(release): v0.1.1`) → merge `fix/plot-json-object-gate` into `main` (repo history is linear; fast-forward) → push `main` → annotated tag `v0.1.1` on the release commit → GitHub release (v0.1.0 body structure: Summary / Highlights / Install / Breaking changes / Full changelog) → `npm publish --access public` → registry verify.

## Verification matrix

1. `npm run typecheck && npx vitest run`: 337 + new cases, all green.
2. `npm run build`: `dist/` rebuilds (it is what gets published).
3. `npm pack --dry-run`: dist + fixtures, version 0.1.1, never src or tests.
4. `stdctl check`: clean before every commit.
5. Post-publish: `npm view schets version` → `0.1.1`; `npm view "schets@^0.1" version` → `0.1.1` (klad's range resolves it unchanged).
