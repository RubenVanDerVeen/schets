# Plan: plot-JSON object gate (third klad adoption) → schets 0.1.1

- **Spec:** `docs/artifacts/features/plot-json-object-gate/2026-12-16-plot-json-object-gate-design.md` (semantics are binding)
- **Branch:** create `fix/plot-json-object-gate` off `main` before Task 1 (repo is clean at `main`, v0.1.0, baseline 10 files / 337 tests green).
- **Expected version bump:** patch, `0.1.0` → `0.1.1` (canonical source: `package.json`, the only sync target). Landed by Task 2.
- **Repo rules that bind every task:** Conventional Commits (hook active via `core.hooksPath .githooks`), agent trailers per `STANDARDS.md` (`Co-Authored-By: <provider>/<model>`, `Agent-Role: executor`), `stdctl check` clean before each commit, one logical change = one commit. No push, no tag, no npm publish from this plan: those are the release tail, dispatched by the planner only after explicit user confirmation.

---

### Task 1: Object-only gate at the mount-loop peek-parse + tests + CHANGELOG + choices entry

**Files:**
- Modify: `src/plot.ts:277-287` (the peek-parse block inside `renderPlotBlocks`' mount loop)
- Modify: `src/plot.test.ts` (new cases inside the existing `describe("renderPlotBlocks")`, right after the "bad JSON" test at ~line 85-91)
- Modify: `CHANGELOG.md` (`[Unreleased]` section, lines 9-13)
- Create: `docs/artifacts/choices/2026-12-16-plot-json-object-gate-decision.md`
- Modify: `docs/artifacts/choices/index.md` (append a row, matching the index's existing format)

**Depends:** none

**Interfaces:**
- Consumes: nothing from earlier tasks.
- Produces: the behavior contract later tasks and klad rely on: any `data-src` of a `div.plot` host that parses to `null`, an array, or a scalar renders the `plot-error` path (`node.classList.add("plot-error")` + `node.textContent = src`) with no function-plot call; object payloads (incl. `{}`) keep mounting. Also produces the `[Unreleased]` `### Fixed` entry that Task 2 rolls into `## [0.1.1]`.

- [ ] **Step 1: Write the failing tests**

Read `src/plot.test.ts` first to confirm the `plotDiv(document, {...})` and `fnPlotMock` helpers' exact usage (copy the "bad JSON" test at ~line 85 as the template). Insert after that test:

```ts
  it("non-object plot JSON (array): plot-error + source visible, no render call", async () => {
    const node = plotDiv(document, { "data-src": "[1,2]" });
    await renderPlotBlocks(document);
    expect(node.classList.contains("plot-error")).toBe(true);
    expect(node.textContent).toBe("[1,2]");
    expect(fnPlotMock).not.toHaveBeenCalled();
  });

  it("non-object plot JSON (JSON string): plot-error + source visible, no render call", async () => {
    const node = plotDiv(document, { "data-src": '"x"' });
    await renderPlotBlocks(document);
    expect(node.classList.contains("plot-error")).toBe(true);
    expect(node.textContent).toBe('"x"');
    expect(fnPlotMock).not.toHaveBeenCalled();
  });

  it("non-object plot JSON (number): plot-error + source visible, no render call", async () => {
    const node = plotDiv(document, { "data-src": "5" });
    await renderPlotBlocks(document);
    expect(node.classList.contains("plot-error")).toBe(true);
    expect(node.textContent).toBe("5");
    expect(fnPlotMock).not.toHaveBeenCalled();
  });

  it("non-object plot JSON (boolean): plot-error + source visible, no render call", async () => {
    const node = plotDiv(document, { "data-src": "true" });
    await renderPlotBlocks(document);
    expect(node.classList.contains("plot-error")).toBe(true);
    expect(node.textContent).toBe("true");
    expect(fnPlotMock).not.toHaveBeenCalled();
  });

  it("null payload: plot-error + source visible (pins the previously-accidental path as contract)", async () => {
    const node = plotDiv(document, { "data-src": "null" });
    await renderPlotBlocks(document);
    expect(node.classList.contains("plot-error")).toBe(true);
    expect(node.textContent).toBe("null");
    expect(fnPlotMock).not.toHaveBeenCalled();
  });

  it("empty object plot JSON still mounts (objects are never a payload error)", async () => {
    const node = plotDiv(document, { "data-src": "{}" });
    await renderPlotBlocks(document);
    expect(node.classList.contains("plot-error")).toBe(false);
    expect(node.hasAttribute("data-rendered")).toBe(true);
    expect(fnPlotMock).toHaveBeenCalled();
  });
```

- [ ] **Step 2: Run the tests to verify which fail**

Run: `npx vitest run src/plot.test.ts`
Expected: the array / string / number / boolean cases **FAIL** (no `plot-error` today, empty chart instead). The `null` case's `plot-error` + source assertions pass already (null errors via the accidental `TypeError`); its `fnPlotMock` assertion may pass or fail depending on where the throw lands, either is fine. The `{}` case passes (pins current mounting). Do not proceed until the four new failures are exactly these.

- [ ] **Step 3: Implement the gate in the mount loop**

Read `src/plot.ts:267-310` first to confirm the exact text and indentation of the peek-parse block (recon shows 4-space indent at this nesting). Replace:

```ts
    let peek: unknown = null;
    try {
      peek = JSON.parse(src);
    } catch {
      peek = null;
    }
```

with:

```ts
    let peek: unknown = null;
    let parsed = false;
    try {
      peek = JSON.parse(src);
      parsed = true;
    } catch {
      peek = null;
    }
    // Object-only gate (third klad adoption, see
    // docs/artifacts/choices/2026-12-16-plot-json-object-gate-decision.md):
    // plot JSON that parses to null, an array, or a scalar is a payload
    // error, the same path as invalid JSON, never a silent empty chart.
    if (parsed && (peek === null || typeof peek !== "object" || Array.isArray(peek))) {
      node.classList.add("plot-error");
      node.textContent = src;
      continue;
    }
```

Touch nothing else: the `data-rendered` stamping order above, the 3D routing guard `if (peek !== null && typeof peek === "object")` below, `renderIntoWrap`, the existing error sites, and `plot3d.ts` stay byte-identical. The parse-failure flow must stay: a failed parse still leaves `peek = null` with `parsed = false` and falls through to the 2D path where `renderIntoWrap`'s `JSON.parse` throws into the existing catch.

- [ ] **Step 4: Run the tests to verify they pass**

Run: `npx vitest run src/plot.test.ts`
Expected: all plot tests pass, 22 existing + 6 new = 28.

- [ ] **Step 5: CHANGELOG `[Unreleased]` entry**

In `CHANGELOG.md`, add a `### Fixed` subsection under `## [Unreleased]` (keep the existing `### Added` CI bullet untouched):

```markdown
### Fixed

- `schets/plot`: valid-but-non-object plot-fence JSON (`null`, arrays, scalars such as `"x"`, `5`, `true`) now renders the `plot-error` path with visible source instead of a silent empty chart, adopting klad's object-only plot gate (the third klad adoption).
```

- [ ] **Step 6: Choices entry + index row**

Create `docs/artifacts/choices/2026-12-16-plot-json-object-gate-decision.md`, matching the structure/frontmatter of the neighboring `2026-12-09-*-decision.md` entries. Full draft content:

```markdown
# Decision: adopt klad's object-only plot-JSON gate (third klad adoption)

## Context

schets 0.1.0 renders valid-but-non-object plot-fence JSON (`"x"`, `[1,2]`, `5`, `true`) as a
silent empty chart. klad's pre-migration renderer (deleted `src/rich-blocks.ts`, commit
`8408e23`) answered the same payloads with the `plot-error` path. klad pinned the gap as a
skipped test and a decision record (klad `docs/artifacts/choices/2026-12-15-schets-plot-object-gate-gap-decision.md`)
rather than patching it locally: the gate belongs in schets.

The 2026-12-09 shared-syntax design positions klad's render/rich-blocks as divergence
references, not port targets, except two adoptions (multiline `$$`, frontmatter-table).

## Decision

Adopt klad's object-only plot gate as the **third klad adoption**. In `renderPlotBlocks`'
mount loop, plot JSON that parses successfully but is not an object (`null`, an array, or a
scalar) takes the same error path as invalid JSON (`plot-error` class + visible source).
Predicate, byte-compatible with klad's original:

    parsed === null || typeof parsed !== "object" || Array.isArray(parsed)

Object payloads (including `{}`) keep all current behavior: 2D function-plot path, 3D routing
(`type: surface|line|vector`), unknown-`type` error. Both `renderPlotBlocks` and `watchPlots`
inherit the gate (they converge on the same mount loop). The 2026-12-09 design doc stays
unedited; this entry extends its adoptions list from two to three.

Alternatives rejected: a klad-shaped `parsePlotSrc` helper (single call site, indirection
without a second consumer); unifying all parse sites behind one helper (touches
`renderIntoWrap`'s signature and the reset-view closure for no behavioral gain).

## Consequences

- Error-path correction only, no API change: released as patch **0.1.1**.
- klad's revisit trigger (from its gap decision) fires after publish: bump the `schets`
  dependency, un-skip the pinned test, drop the CHANGELOG Known-issues entry. klad's
  `^0.1.0` range already admits 0.1.1.
- hermes-console inherits the stricter behavior (garbage payloads show `plot-error` instead
  of an empty chart), intended unification; its suite has no pin of the old behavior.
```

Then append the corresponding row to `docs/artifacts/choices/index.md`, matching its existing row format.

- [ ] **Step 7: Full gate**

Run: `npm run typecheck && npx vitest run`
Expected: 10 test files, 343 tests (337 + 6), all green. Then `npm run build`: clean emit to `dist/`.

- [ ] **Step 8: Commit**

```bash
stdctl check
git add src/plot.ts src/plot.test.ts CHANGELOG.md docs/artifacts/choices/2026-12-16-plot-json-object-gate-decision.md docs/artifacts/choices/index.md
git commit -m "fix(plot): reject non-object plot JSON with plot-error"
```

One commit (one logical change). The commit-msg hook is active; the executor appends its `Co-Authored-By` / `Agent-Role` trailers per `STANDARDS.md`.

---

### Task 2: Release prep: version 0.1.1 + CHANGELOG roll-up

**Files:**
- Modify: `package.json:3` (`"version": "0.1.0"` → `"0.1.1"`)
- Modify: `CHANGELOG.md` (roll `[Unreleased]` into `## [0.1.1] - 2026-12-16`; update link refs)

**Depends:** Task 1

**Interfaces:**
- Consumes: the `[Unreleased]` `### Fixed` entry written by Task 1.
- Produces: the release-ready state (`package.json` at `0.1.1`, `## [0.1.1] - 2026-12-16` CHANGELOG section) that the release tail (merge, tag `v0.1.1`, GitHub release, `npm publish`) operates on after user confirmation.

- [ ] **Step 1: Bump the version**

`package.json`: `"version": "0.1.0"` → `"version": "0.1.1"`. No other sync targets exist (canonical source per AGENTS.md §Versioning).

- [ ] **Step 2: Roll up the CHANGELOG**

Replace the `## [Unreleased]` body and add the release section (keep an empty `[Unreleased]` header; move both entries: the CI bullet never sat in a released CHANGELOG section, its provenance note prevents double-counting against the v0.1.0 GitHub release notes that already announced it):

```markdown
## [Unreleased]

## [0.1.1] - 2026-12-16

### Added

- CI workflow (`.github/workflows/ci.yml`): typecheck and unit tests on push and pull request, plus a `marked` peer matrix over majors 15 and 18 proving the `^15 || ^18` peer range. (Landed after the v0.1.0 tag and already announced in the v0.1.0 GitHub release notes; recorded here so no CHANGELOG entry is lost.)

### Fixed

- `schets/plot`: valid-but-non-object plot-fence JSON (`null`, arrays, scalars such as `"x"`, `5`, `true`) now renders the `plot-error` path with visible source instead of a silent empty chart, adopting klad's object-only plot gate (the third klad adoption).
```

Update the link refs at the bottom: `[Unreleased]: https://github.com/RubenVanDerVeen/schets/compare/v0.1.1...HEAD`, add `[0.1.1]: https://github.com/RubenVanDerVeen/schets/releases/tag/v0.1.1`, keep `[0.1.0]` as-is.

- [ ] **Step 3: Full gate + pack check**

Run: `npm run typecheck && npx vitest run` → 10 files / 343 tests green. `npm run build` → clean. `npm pack --dry-run` → tarball shows `package.json` version 0.1.1 and contains `dist/` + `fixtures/` only, never `src/` or tests.

- [ ] **Step 4: Commit**

```bash
stdctl check
git add package.json CHANGELOG.md
git commit -m "chore(release): v0.1.1"
```

Trailers per `STANDARDS.md` as in Task 1.

---

## Close-out (orchestrator)

- Documenter writes the execution report to `docs/artifacts/features/plot-json-object-gate/2026-12-16-plot-json-object-gate-report.md` and runs the README/catalog freshness check (nothing to update: no new module, no catalog lists changed).
- **Ship-bump: skipped, owned by Task 2** (the version bump and CHANGELOG roll-up already landed as `chore(release): v0.1.1`).
- **Choices entry: skipped, owned by Task 1** (already written and indexed).
- **The orchestrator stops at the final report.** No merge to `main`, no push, no tag, no `npm publish`: the release tail runs only after the planner obtains explicit user confirmation: fast-forward `fix/plot-json-object-gate` into `main`, push `main`, annotated tag `v0.1.1` on the `chore(release)` commit, GitHub release (v0.1.0 body structure: Summary / Highlights / Install / Breaking changes: none / Full changelog), `npm publish --access public`, then registry verify (`npm view schets version` → `0.1.1`, `npm view "schets@^0.1" version` → `0.1.1`).
