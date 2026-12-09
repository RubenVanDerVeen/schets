# Plan: build and publish the `schets` note-syntax package

Date: 2026-12-09
Design (binding contract): `docs/artifacts/features/schets/2026-12-09-schets-shared-syntax-design.md`, alongside this plan in this repo; read it before starting. API names in the design's "API sketch" are binding.

**Execution context:** this plan runs in a NEW repository at `~/projects/Tools/schets`
(create/scaffold it here; Task 1). It is the single plan for building, testing, and
publishing the shared note-syntax package.

**Hard rules:**

- Source repos are **READ-ONLY** during this run:
  - `/home/ruben/projects/Hobby/private-console` (Svelte console; the primary port source)
  - `/home/ruben/projects/Tools/klad` (public Tauri app; divergence reference + two adoptions)
  Never edit, commit, or push in either. Ports read from them; deltas are applied here.
- No Svelte, no Tauri imports in schets. Framework-agnostic TS only.
- Conventional Commits 1.0.0 (`.githooks/commit-msg` activated in Task 1).
- Versioning: `package.json` is the canonical version source; initial release `0.1.0`;
  Keep-a-Changelog `CHANGELOG.md`; tags `v*` trigger CI (publish stays manual for 0.1.0).
- Line numbers in source anchors are as-of 2026-12-09; **function/constant names are the
  stable anchor**: locate by name if lines shifted.

**Verification commands** (from schets repo root, every task):
```bash
npm run typecheck && npx vitest run
```

---

### Task 1: Scaffold the schets repo + adopt the plan docs

**Files:**
- Create: `package.json`, `tsconfig.json`, `vitest.config.ts`, `LICENSE`, `README.md` (stub), `CHANGELOG.md`, `AGENTS.md`, `STANDARDS.md`, `.gitignore`, `.githooks/commit-msg`
- Create: `src/sanity.test.ts`
- Pre-existing (do not recreate): `docs/artifacts/features/schets/2026-12-09-schets-shared-syntax-design.md` + `2026-12-09-schets-plugin-plan.md`: initial repo state, committed in this task

**Depends:** none

**Interfaces:**
- Consumes: nothing (the design + plan docs are already in-repo under `docs/artifacts/features/schets/`).
- Produces: an npm-scaffolded ESM TypeScript repo at `~/projects/Tools/schets` with subpath
  export map, vitest+jsdom green, git initialized on `main` (the design + plan docs
  committed as the repo's initial state).

- [ ] **Step 1: Resolve the package name**

```bash
npm view schets version
```
If it 404s (name free) → package name `schets`. If it exists → `@rubenvanderveen/schets`.
Record the decision; every later reference to `schets` means the resolved name.

- [ ] **Step 2: git init**

```bash
cd ~/projects/Tools/schets
git init -b main
mkdir -p src .githooks
```
(The `docs/artifacts/features/schets/` tree already exists; it is the repo's initial
content, committed in this task's commit, not copied at execution time.)

- [ ] **Step 3: Write `package.json`**

```json
{
  "name": "schets",
  "version": "0.1.0",
  "description": "Custom note syntax: grammar, rendering, live-editor round-trip (columns/mermaid/plot fences, KaTeX math, image width suffixes, citations, wikilinks)",
  "type": "module",
  "license": "MIT",
  "engines": { "node": ">=22" },
  "files": ["dist", "fixtures", "README.md", "LICENSE"],
  "exports": {
    "./grammar": { "types": "./dist/grammar.d.ts", "import": "./dist/grammar.js" },
    "./render": { "types": "./dist/render.d.ts", "import": "./dist/render.js" },
    "./live": { "types": "./dist/live.d.ts", "import": "./dist/live.js" },
    "./mermaid": { "types": "./dist/mermaid.d.ts", "import": "./dist/mermaid.js" },
    "./plot": { "types": "./dist/plot.d.ts", "import": "./dist/plot.js" },
    "./plot3d": { "types": "./dist/plot3d.d.ts", "import": "./dist/plot3d.js" },
    "./wikilinks": { "types": "./dist/wikilinks.d.ts", "import": "./dist/wikilinks.js" },
    "./citations": { "types": "./dist/citations.d.ts", "import": "./dist/citations.js" },
    "./package.json": "./package.json"
  },
  "scripts": {
    "build": "tsc -p tsconfig.json",
    "typecheck": "tsc -p tsconfig.json --noEmit",
    "test": "vitest run"
  },
  "peerDependencies": {
    "marked": "^15.0.0 || ^18.0.0",
    "marked-katex-extension": "^5.1.0",
    "katex": "^0.18.0",
    "dompurify": "^3.4.0"
  },
  "devDependencies": {
    "marked": "^18.0.5",
    "marked-katex-extension": "^5.1.12",
    "katex": "^0.18.7",
    "dompurify": "^3.4.8",
    "mermaid": "^11.17.2",
    "function-plot": "^1.25.4",
    "plotly.js-gl3d-dist-min": "^4.1.2",
    "typescript": "~6.0.2",
    "vitest": "^4.1.8",
    "jsdom": "^29.1.1"
  }
}
```
(Deps mirror private-console `frontend/package.json` versions; the port sources run on
exactly these. `mermaid`/`function-plot`/`plotly.js-gl3d-dist-min` are devDependencies
**only**, deliberately NOT `optionalDependencies`, which npm auto-installs into every
consumer; the hosts lazy-import them at runtime and each consumer installs the ones it
uses. The README (Task 7) documents this.)

- [ ] **Step 4: `tsconfig.json`, `vitest.config.ts`, `.gitignore`**

`tsconfig.json`:
```json
{
  "compilerOptions": {
    "target": "ES2020",
    "module": "ESNext",
    "moduleResolution": "bundler",
    "lib": ["ES2020", "DOM", "DOM.Iterable"],
    "strict": true,
    "declaration": true,
    "outDir": "dist",
    "rootDir": "src",
    "skipLibCheck": true,
    "isolatedModules": true
  },
  "include": ["src"]
}
```
`vitest.config.ts`:
```ts
import { defineConfig } from "vitest/config";
export default defineConfig({
  test: { environment: "jsdom", globals: true },
});
```
`.gitignore`: `node_modules/`, `dist/`, `*.tsbuildinfo`

- [ ] **Step 5: `LICENSE` (MIT), `README.md` stub, `CHANGELOG.md`, `AGENTS.md`, `STANDARDS.md`, commit hook**

`LICENSE`:
```
MIT License

Copyright (c) 2026 Ruben van der Veen

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```
`README.md` (stub; full docs in Task 7): name, one-paragraph purpose, MIT, "docs land in
Task 7". `CHANGELOG.md`: Keep-a-Changelog 1.1.0 header + `## [Unreleased]` + `## [0.1.0] - TBD`
with "Initial extraction of the shared note syntax from private-console and klad."
`AGENTS.md` + `STANDARDS.md`: generate with the `project-standardization` skill, **small
tier** (load the skill and follow it). AGENTS.md must contain: overview (what schets is,
source provenance private-console + klad), stack (TS ESM, vitest+jsdom), commands
(`npm run typecheck`, `npx vitest run`, `npm run build`), Conventional Commits + hook path
(`git config core.hooksPath .githooks`), and a `### Versioning` subsection declaring
`package.json` as the canonical version source (semver, tags `v*`, manual
`npm publish --access public`).
`.githooks/commit-msg`: use the project-standardization skill's `templates/commit-msg`
(sh + grep Conventional Commits enforcer).

- [ ] **Step 6: sanity test + verify**

`src/sanity.test.ts`:
```ts
import { describe, it, expect } from "vitest";
describe("scaffold", () => { it("runs", () => { expect(true).toBe(true); }); });
```
```bash
npm install
git config core.hooksPath .githooks
npm run typecheck && npx vitest run
```
Expected: install clean, 1 test PASS.

- [ ] **Step 7: Commit**

```bash
git add -A
git commit -m "chore: scaffold schets package repo with plan docs"
```

---

### Task 2: Port the grammar core (`src/grammar.ts`)

**Files:**
- Create: `src/grammar.ts`, `src/grammar.test.ts`
- Read-only sources: `/home/ruben/projects/Hobby/private-console/frontend/src/lib/{markdown.ts, liveMarkdown.ts, plot.ts, plot3d.ts, citations.ts}`

**Depends:** Task 1

**Interfaces:**
- Consumes: nothing from other tasks.
- Produces (binding for Tasks 4, 5, 6, 7):
```ts
export const IMG_SIZE_RE: RegExp;   // /^[!\[]…{N%}/; from markdown.ts:16
export const SIZE_SUFFIX_RE: RegExp; // /^\{(\d{1,3}(?:\.\d+)?)%\}/; from liveMarkdown.ts:21
export const CITE_RE: RegExp;       // /\[(local|session|web):([^\]]+)\]/g; from citations.ts:8 (the /g loop form).
                                     // Render's inline tokenizer derives its anchored form from the same
                                     // source: new RegExp("^" + CITE_RE.source); one pattern, flag forms
                                     // per use-site; never fork the pattern itself.
export const PURE_AMOUNT_RE: RegExp; // anchored ^\d+([.,]\d+)*$; from markdown.ts:196 (math inline guards)
export const CURVE_COLORS: readonly string[];      // from plot3d.ts:17 (d3 schemeCategory10)
export function escapeHtml(s: string): string;    // dedupe from markdown.ts/liveMarkdown.ts copies
export function escapeAttr(s: string): string;
export interface FnCompiler {
  compile(expr: string, variables: readonly string[]): ((...vals: number[]) => number) | null;
}
export const safeSubsetCompiler: FnCompiler;      // wraps compileSurfaceFn, the single default
export function compileSurfaceFn(expr: string, variables?: readonly string[]): ((x: number, y: number) => number) | null; // from plot3d.ts:114
export function rewriteExprToMath(expr: string, variables?: string[]): string;  // from plot3d.ts:137; 2D path: string rewriter
```
(`compileFn2d` stays a PRIVATE wrapper inside `src/plot.ts` exactly as in HC's `plot.ts`
today; it returns a rewritten string, not a closure; it is not part of the public surface.)

- [ ] **Step 1: Write the failing test**

Port test cases into `src/grammar.test.ts` from these source suites (copy the cases, adjust
imports to `./grammar`):
- `compileSurfaceFn` safe-subset cases from `frontend/src/lib/plot3d.test.ts` (accept:
  `pi`, `sign(x)`, `e^x`, implicit multiplication, `x*y`; reject: identifiers outside the
  subset, function calls outside the whitelist, empty).
- fn-rewrite cases from `frontend/src/lib/plot.test.ts` (`pi` → `Math.PI`, implicit mult
  made explicit, raw-string fallback).
- `IMG_SIZE_RE` + `SIZE_SUFFIX_RE` accept/reject cases from `markdown.test.ts` and
  `liveMarkdown.test.ts` (accept `![alt](src.png){45%}`; reject `{450%}`, `{45}`, no suffix).
- `CITE_RE` capture cases from `citations.test.ts` (`[web:abc]` → kind `web`, id `abc`).
- `PURE_AMOUNT_RE` accept/reject cases from `markdown.test.ts` (accept `1`, `1,5`, `1.5.2`;
  reject `1 5`, `a1`, empty).
- New `safeSubsetCompiler` cases: `compile("x*y", ["x","y"])` non-null and callable;
  `compile("x*y", ["x"])` null (unknown variable); parity: same inputs as `compileSurfaceFn`.

- [ ] **Step 2: Run it; expect import failures**

```bash
npx vitest run src/grammar.test.ts
```
Expected: FAIL (`./grammar` does not exist).

- [ ] **Step 3: Port the implementation**

Create `src/grammar.ts`. Move verbatim (adjust only import paths + add `export`):
- `CURVE_COLORS`, `compileSurfaceFn`, `rewriteExprToMath` (+ their private helpers:
  the token whitelist, `_PLOT_TOKEN_RE`-equivalent tokenizer TS side) from `plot3d.ts`.
- `IMG_SIZE_RE` from `markdown.ts:16`, `SIZE_SUFFIX_RE` from `liveMarkdown.ts:21`,
  `CITE_RE` from `citations.ts:8` (keep the module-level twin semantics; lastIndex is
  reset per use as in the source; do not introduce variants), `PURE_AMOUNT_RE` from
  `markdown.ts:196` (anchored: `^\d+([.,]\d+)*$`).
- `escapeHtml`/`escapeAttr`: take the implementation from `markdown.ts`, delete the duplicates.
Then add the new glue:
```ts
export interface FnCompiler {
  compile(expr: string, variables: readonly string[]): ((...vals: number[]) => number) | null;
}
export const safeSubsetCompiler: FnCompiler = {
  compile: (expr, variables) => {
    const fn = compileSurfaceFn(expr, variables);
    return fn ? (...vals: number[]) => fn(vals[0] ?? 0, vals[1] ?? 0) : null;
  },
};
```

- [ ] **Step 4: Verify + commit**

```bash
npm run typecheck && npx vitest run src/grammar.test.ts
git add src/grammar.ts src/grammar.test.ts
git commit -m "feat(grammar): port shared regexes, curve palette and safe-subset fn compiler"
```

---

### Task 3: Port the pure modules (`src/wikilinks.ts`, `src/citations.ts`)

**Files:**
- Create: `src/wikilinks.ts`, `src/citations.ts`, `src/wikilinks.test.ts`, `src/citations.test.ts`
- Read-only sources: `frontend/src/lib/{wikilinks.ts, citations.ts, types.ts}` + their test files

**Depends:** Task 1

**Interfaces:**
- Consumes: nothing from Task 2 (wikilinks/citations are standalone; `CITE_RE` stays their
  private twin re-exported from grammar only if trivially identical; prefer importing
  `CITE_RE` from `./grammar` and deleting the local copy).
- Produces (binding for Tasks 4, 6): wholesale exports of `wikilinks.ts`
  (`matchWikilink`, `WikiLink`, `LinkIndex`, `Resolution`, `buildResolution`,
  `resolveTarget`, `autocompleteQuery`, `Candidate`, `filterCandidates`) and `citations.ts`
  (`Segment`, `renderCitations`, `looksLikeWebUrl`, `normalizeWebUrl`, `citedSourcesFromText`,
  `CitedSource`, now defined and exported here instead of imported from `types.ts`).

- [ ] **Step 1: Port `wikilinks.ts` verbatim**

Copy the whole file. It is a pure module (header says so); the only change is exporting
`WIKILINK`/`HEAD_RE`-level grammar constants from here is NOT required; keep the file's
own private regex, byte-identical to `backend/notelinks.py`'s grammar (hard invariant; do
not touch the pattern).
Port `frontend/src/lib/wikilinks.test.ts` alongside, imports adjusted.

- [ ] **Step 2: Port `citations.ts` with the type inlined**

Copy the file; replace `import type { CitedSource } from "./types"` with the type defined
+ exported locally (read its shape in `frontend/src/lib/types.ts` and copy the declaration
verbatim). Delete the local `CITE_RE` twin and import it from `./grammar` instead; the
regex must remain the one grammar (AGENTS.md invariant, `backend/research.py` twin).
Port `citations.test.ts` alongside.

- [ ] **Step 3: Verify + commit**

```bash
npm run typecheck && npx vitest run src/wikilinks.test.ts src/citations.test.ts
git add src/wikilinks.ts src/citations.ts src/wikilinks.test.ts src/citations.test.ts
git commit -m "feat(wikilinks,citations): port pure grammar modules with tests"
```

---

### Task 4: Port the renderer (`src/render.ts`)

**Files:**
- Create: `src/render.ts`, `src/render.test.ts`
- Read-only sources: `frontend/src/lib/markdown.ts`, `frontend/src/lib/markdown.test.ts`,
  klad `/home/ruben/projects/Tools/klad/src/render.ts` (frontmatter + multiline-$$ references)

**Depends:** Task 2, Task 3

**Interfaces:**
- Consumes: `IMG_SIZE_RE`, `CITE_RE`, `PURE_AMOUNT_RE`, `escapeHtml`, `escapeAttr` from `./grammar`;
  `matchWikilink` from `./wikilinks`; `renderCitations` grammar from `./citations`.
- Produces (binding for klad later; HC consumes via its adapter):
```ts
export interface RenderOptions {
  resolveImageSrc?: (src: string, docDir: string, kind: "note" | "artifact") => string;
  features?: { frontmatterTable?: boolean };
}
export function createRenderer(opts?: RenderOptions): {
  renderMarkdown(md: string): string;               // 500-entry LRU cache, DOMPurify-sanitized
  renderDocMarkdown(md: string, baseDir: string): string;
};
```
`frontmatterTable` defaults off (klad-only feature). Citations/wikilink chips, math,
columns, fences, `{N%}` widths are always on; they are the syntax, not config.

- [ ] **Step 1: Port the test suite first**

Copy `frontend/src/lib/markdown.test.ts` → `src/render.test.ts`. Adjustments:
- Import `createRenderer` from `./render`; construct a renderer per describe-block:
  `const { renderMarkdown, renderDocMarkdown } = createRenderer({ resolveImageSrc: mockResolve })`
  where `mockResolve` mirrors `frontend/src/lib/images.test.ts` behavior (note vs artifact
  routing), port those cases too (they pin the hook contract).
- Add new cases (behavior unification, design §"Behavior unifications"):
  - multiline `$$…$$` inline math mid-paragraph now renders (port klad's
    `render.ts:174-177` branch behavior: trim + allow newlines in the two-dollar case).
  - fence info-string case-insensitive already true on render side; add explicit
    ```` ```Mermaid ```` case.
- Every other case ports unchanged (citations chips, sanitize, GFM, columns, plot/mermaid
  fence hosts, `{N%}` widths, cache eviction, `renderDocMarkdown` img rewrite).

- [ ] **Step 2: Run; expect FAIL** (`./render` missing).

- [ ] **Step 3: Port the implementation**

Move `markdown.ts` into `src/render.ts` with these deltas:
1. Factory: wrap the module in `createRenderer(opts)`; the marked instance, extension set,
   and 500-entry LRU cache become instance-scoped (cache key = raw md, exactly as today).
2. `resolveImageSrc` from `./images` → `opts.resolveImageSrc` (undefined ⇒ src passes
   through unchanged). `renderDocMarkdown(md, baseDir)`'s DOMParser rewrite calls
   `opts.resolveImageSrc?.(raw, baseDir, "artifact") ?? raw`; same two-phase shape
   (cached render keyed on md, rewrite per baseDir).
3. `IMG_SIZE_RE`/`CITE_RE`/`PURE_AMOUNT_RE`/escapes from `./grammar` (unconditional;
   they live there); render's inline citation tokenizer derives its anchored form from
   `CITE_RE.source` (`new RegExp("^" + CITE_RE.source)`); pattern single-sourced, flag
   form local. Wikilink chip rendering uses `matchWikilink` from `./wikilinks`; citation
   and wikilink chips are always on.
4. Inline math: adopt klad's multiline `$$` two-dollar branch (trim, newlines allowed);
   keep HC's `PURE_AMOUNT_RE` guards (imported from `./grammar`).
5. DOMPurify `ADD_ATTR` union: `data-src, data-size, data-latex, data-kind, data-id,
   data-file-src, mathvariant, stretchy, encoding` (union of HC + klad lists).
6. `frontmatterTable` feature (default off): port klad `render.ts:107` `frontmatterExtension`
   (yaml frontmatter → table) behind the flag.

- [ ] **Step 4: Verify + commit**

```bash
npm run typecheck && npx vitest run src/render.test.ts
git add src/render.ts src/render.test.ts
git commit -m "feat(render): port marked renderer with injectable hooks and unified math fixes"
```

---

### Task 5: Port the render hosts (`src/mermaid.ts`, `src/plot.ts`, `src/plot3d.ts`)

**Files:**
- Create: `src/mermaid.ts`, `src/plot.ts`, `src/plot3d.ts`, `src/mermaid.test.ts`,
  `src/plot.test.ts`, `src/plot.render.test.ts`, `src/plot3d.test.ts`
- Read-only sources: `frontend/src/lib/{mermaid.ts, plot.ts, plot3d.ts}` + their tests

**Depends:** Task 2

**Interfaces:**
- Consumes: `CURVE_COLORS`, `compileSurfaceFn`, `rewriteExprToMath` from `./grammar`
  (the one grammar; no per-host injection exists by design; see design §"matrium hook");
  DOM contract: rendered fences produce `div.mermaid[data-src]` and the plot placeholder
  divs exactly as today (byte-identical HTML shapes; tests construct these directly, no
  `./render` dependency).
- Produces (binding for HC adapter + klad):
```ts
// mermaid.ts
export type MermaidTheme = "default" | "dark" | …; // as in source
export function mermaidThemeFor(dataTheme: string): MermaidTheme;
export async function renderMermaidBlocks(root: ParentNode): Promise<void>;
export function invalidateRenderedMermaid(root: ParentNode): number;
export async function applyMermaidTheme(theme: MermaidTheme): Promise<void>;
export function watchMermaid(node: HTMLElement): { destroy(): void }; // was mermaidAuto; plain observer fn, Svelte-action shaped
// plot.ts
export async function renderPlotBlocks(root: ParentNode): Promise<void>;
export function watchPlots(node: HTMLElement): { destroy(): void }; // was plotAuto
// plot3d.ts: parseSurfaceOptions, parseLineOptions, parseVectorOptions, sampleGrid,
// mountSurface, mountLine, mountVector, option types; re-export CURVE_COLORS +
// compileSurfaceFn from ./grammar (name-compat re-exports).
```

- [ ] **Step 1: Port tests first**

Copy `mermaid.test.ts`, `plot.test.ts`, `plot.render.test.ts`, `plot3d.test.ts` from
`frontend/src/lib/`, imports adjusted (`./mermaid`, `./plot`, `./plot3d`, `./grammar`).
The suites already construct host DOM directly (data-rendered stamping, `-->` mXSS
fallback, idempotence, JSON parse/stamp, legend chips, chevron collapse, reset view,
KaTeX chip labels, safe-subset rewriting, routing surface/line/vector→plotly vs
2D→function-plot, Viridis, NaN gaps, [16,500] clamp symmetry). Keep every case.

- [ ] **Step 2: Run; expect FAIL.**

- [ ] **Step 3: Port the implementations**

- `mermaid.ts`: verbatim port; `mermaidAuto` → `watchMermaid` (rename only; it is already
  a plain `(node) => {destroy}` observer, no Svelte import). `applyMermaidTheme()` becomes
  `applyMermaidTheme(theme: MermaidTheme)`; move the document-theme reading OUT (caller
  supplies the theme; `mermaidThemeFor(dataTheme)` already maps it).
- `plot.ts`: verbatim port of `renderPlotBlocks` + `plotAuto`→`watchPlots`; `CURVE_COLORS`
  etc. imported from `./grammar`/`./plot3d` instead of defined/re-exported locally; the 2D
  compile path keeps using `rewriteExprToMath` from `./grammar` (string rewriter feeding
  function-plot's string `fn`, as today; no injection seam).
- `plot3d.ts`: verbatim port minus `CURVE_COLORS`/`compileSurfaceFn`/`rewriteExprToMath`
  (now in grammar; re-export from `./grammar` for name compatibility). Mounts keep lazy
  `plotly.js-gl3d-dist-min` dynamic imports and the [16,500] symmetric clamp
  (2026-10-13 choice).

- [ ] **Step 4: Verify + commit**

```bash
npm run typecheck && npx vitest run src/mermaid.test.ts src/plot.test.ts src/plot.render.test.ts src/plot3d.test.ts
git add src/mermaid.ts src/plot.ts src/plot3d.ts src/mermaid.test.ts src/plot.test.ts src/plot.render.test.ts src/plot3d.test.ts
git commit -m "feat(hosts): port mermaid, 2D and 3D plot hosts over the shared grammar"
```

---

### Task 6: Port the live-editor round-trip (`src/live.ts`)

**Files:**
- Create: `src/live.ts`, `src/live.test.ts`
- Read-only sources: `frontend/src/lib/liveMarkdown.ts` (≈800 lines),
  `frontend/src/lib/liveMarkdown.test.ts` (≈1137 lines), klad `render.ts:174-177` reference

**Depends:** Task 2, Task 3

**Interfaces:**
- Consumes: `SIZE_SUFFIX_RE`, `CITE_RE`, escapes from `./grammar`; `matchWikilink` from
  `./wikilinks`; hooks (below) injected by the consumer.
- Produces (binding for the HC adapter):
```ts
export interface LiveHooks {
  resolveImageSrc: (src: string, docDir: string, kind: "note" | "artifact") => string;
  isViewerPath: (path: string) => boolean;
  viewerKind: (path: string) => string;
}
export function createLiveMarkdown(hooks: LiveHooks): {
  setNoteDir(dir: string): void;             // instance state; the module global dies
  parseMarkdown(md: string): Block[];
  blocksToHtml(blocks: Block[]): string;
  htmlToMarkdown(html: string): string;
  renderInline(src: string): string;
  blockElement(block: Block): HTMLElement;
  detectBlockKind(text: string): BlockKind;
  headingFromPrefix(line: string): BlockKind | null;
};
export type Block; export type BlockKind;   // as in source
```

- [ ] **Step 1: Port the test suite first**

Copy `liveMarkdown.test.ts` → `src/live.test.ts`. Adjustments:
- `setNoteDir` tests (:629-845 region) construct via
  `const live = createLiveMarkdown({ resolveImageSrc: mock, isViewerPath: p => /\.xlsx?$/i.test(p), viewerKind: () => "sheet" })`
  then `live.setNoteDir(dir)`; semantics identical, scope now instance.
- New cases (unifications): fence detection case-insensitive in the editor path
  (```` ```MERMAID ```` round-trips byte-identically via `data-src`); multiline `$$…$$`
  chip accepted (adopt klad's trim branch; the live editor's known limitation, its
  in-source "ponytail" comment, closes here).
- Everything else ports unchanged (block grammar, round-trip byte-identity, atomic
  regions, tables, viewer-file embeds, columns, math, `data-file-src`-only serializer).

- [ ] **Step 2: Run; expect FAIL.**

- [ ] **Step 3: Port the implementation**

Move `liveMarkdown.ts` → `src/live.ts`, deltas:
1. Factory `createLiveMarkdown(hooks)` wraps the module; `currentNoteDir` +
   `setNoteDir` become instance state; `resolveImageSrc`/`isViewerPath`/`viewerKind`
   come from hooks (were imports of `./images`, `./noteFiles`).
2. `matchWikilink` from `./wikilinks`; `SIZE_SUFFIX_RE`/`CITE_RE`/escapes from `./grammar`.
3. Multiline `$$` acceptance in the math-chip detection (klad branch).
4. Fence regexes case-insensitive (`/i`); round-trip byte-identity preserved because the
   raw fence text lives in `data-src`.
5. Serializer contract unchanged: reads `data-src`/`data-file-src`/`data-latex` only,
   never descends into mounted children.

- [ ] **Step 4: Verify + commit**

```bash
npm run typecheck && npx vitest run src/live.test.ts
git add src/live.ts src/live.test.ts
git commit -m "feat(live): port live-editor round-trip with injected hooks and unified fences"
```

---

### Task 7: Conformance fixtures, package finalization, README

**Files:**
- Create: `fixtures/grammar.json`, `src/fixtures.test.ts`
- Modify: `package.json` (nothing structural; `files` already covers `dist` + `fixtures`), `README.md` (full docs), `CHANGELOG.md`

**Depends:** Task 2, Task 3, Task 4, Task 5, Task 6

**Interfaces:**
- Consumes: all module APIs above.
- Produces: `schets/fixtures/grammar.json`, the PDF-parity contract consumed by
  private-console's `tests/test_pdf_render_grammar.py` (that repo's migration plan, Task 5,
  reads it from `frontend/node_modules/schets/fixtures/grammar.json`). Schema v1:

```json
{
  "version": 1,
  "imgSize":       [{ "input": "![alt](src.png){45%}", "match": true, "alt": "alt", "src": "src.png", "pct": "45" }],
  "wikilink":      [{ "input": "[[Target#Head|Label]]", "match": true, "target": "Target", "head": "Head", "label": "Label" }],
  "citation":      [{ "input": "[web:abc123]", "match": true, "kind": "web", "id": "abc123" }],
  "fenceOpen":     [{ "input": "```mermaid", "match": true, "kind": "mermaid" }],
  "columnsSplit":  [{ "lines": ["a", "||", "b"], "parts": 2 }],
  "mathAmount":    [{ "input": "1,5", "match": true }, { "input": "1 5", "match": false }],
  "plotToken":     [{ "expr": "pi*x", "compiles": true }, { "expr": "foo(x)", "compiles": false }],
  "curveColors":   ["#1f77b4", "#ff7f0e", "#2ca02c", "#d62728", "#9467bd", "#8c564b", "#e377c2", "#7f7f7f", "#bcbd22", "#17becf"]
}
```
Populate each section with 5–10 representative cases lifted from the ported test suites,
including the negative cases shown above. `curveColors` must equal the `CURVE_COLORS`
values exactly (copy from `src/grammar.ts`).

- [ ] **Step 1: Write the fixture test**

`src/fixtures.test.ts`: load `fixtures/grammar.json`, assert schets passes its own corpus:
`IMG_SIZE_RE` exec matches `match`+captures, `matchWikilink` fields, `CITE_RE` kind/id,
fence-open regex accepts `mermaid|plot|columns` case-insensitively, columns split on
`||`-only lines, `PURE_AMOUNT_RE` accept/reject equals `match`, `safeSubsetCompiler.compile(expr,
["x","y"])` null-ness equals `compiles`, `CURVE_COLORS` deep-equals `curveColors`.

- [ ] **Step 2: Run (fails until fixtures exist) → author `fixtures/grammar.json` → green**

```bash
npx vitest run src/fixtures.test.ts
```

- [ ] **Step 3: README (full) + CHANGELOG finalize**

README sections: what schets is (provenance: extracted from private-console + klad, MIT);
install + dependency note (peers: marked/marked-katex-extension/katex/dompurify; hosts
lazy-import mermaid/function-plot/plotly at runtime; consumers install the ones they
use, bundles pay per feature); quick starts for `createRenderer`,
`createLiveMarkdown`, `watchMermaid`/`watchPlots` (Svelte-action-shaped observers);
the `FnCompiler` + `safeSubsetCompiler` seam and the matrium future; the
`features.frontmatterTable` flag; the fixtures file + how a Python mirror consumes it
(`pdf_render.py` parity testing); versioning (semver, tags, manual
`npm publish --access public`); CHANGELOG link. `CHANGELOG.md`: finalize `0.1.0` entry
(module list per this plan).

- [ ] **Step 4: Build + full suite + commit**

```bash
npm run build && ls dist/ fixtures/ && npx vitest run
git add fixtures/grammar.json src/fixtures.test.ts README.md CHANGELOG.md
git commit -m "feat(fixtures): grammar conformance corpus, README and package finalization"
```
Expected: `dist/` contains all module `.js`+`.d.ts`, `fixtures/grammar.json` present.

---

### Task 8: CI matrix, GitHub remote, npm publish 0.1.0, smoke install

**Files:**
- Create: `.github/workflows/ci.yml`
- Modify: `CHANGELOG.md` (0.1.0 date), `package.json` (nothing; version already 0.1.0)

**Depends:** Task 7

**Interfaces:**
- Consumes: the built, tested package from Tasks 1–7.
- Produces: **the published package; the final report MUST state: published npm name
  (schets or @rubenvanderveen/schets), exact version, repo URL, and the subpath list.**
  The private-console migration plan consumes exactly these four facts.

- [ ] **Step 1: CI workflow**

`.github/workflows/ci.yml`, on push/PR: `npm ci`, `npm run typecheck`, `npx vitest run`;
a second matrix job installs `marked@15` over the lockfile
(`npm ci && npm install marked@^15.0.12 --no-save && npx vitest run`) proving the
peer range `^15 || ^18` (klad's major) genuinely passes.

- [ ] **Step 2: Commit CI, create the public remote, push**

```bash
git add .github/workflows/ci.yml
git commit -m "chore(ci): test matrix across marked 15 and 18"
gh repo create RubenVanDerVeen/schets --public --source=. --push
```
(If `gh` is not authed, stop and ask the user; do not fall back to a private repo.)

- [ ] **Step 3: Verify package contents, publish, tag**

```bash
npm run build && npx vitest run
npm pack --dry-run        # confirm: dist/*, fixtures/grammar.json, README, LICENSE; NO src/, NO tests
npm whoami                # must be authed; if not, npm login (ask the user), then:
npm publish --access public
git tag -a v0.1.0 -m "schets 0.1.0: shared note syntax extracted from private-console and klad"
git push origin main --tags
```

- [ ] **Step 4: Smoke-install from a clean directory**

```bash
mkdir -p /tmp/opencode/schets-smoke && cd /tmp/opencode/schets-smoke
npm init -y >/dev/null
npm install schets@0.1.0 marked@18 marked-katex-extension katex dompurify
node -e "import('schets/grammar').then(m => { const ok = m.IMG_SIZE_RE.test('![a](s.png){45%}') && m.compileSurfaceFn('pi*x', ['x','y']) !== null && m.PURE_AMOUNT_RE.test('1,5'); console.log(ok ? 'SMOKE OK' : 'SMOKE FAIL'); process.exit(ok ? 0 : 1); })"
```
Expected: `SMOKE OK`, exit 0. (The render/live paths need a DOM; bare `node` has none;
so the smoke deliberately covers the DOM-free `schets/grammar` subpath; jsdom coverage of
render/live/hosts is schets' own vitest suite's job from Tasks 4–6, and `npm pack
--dry-run` in Step 3 already proved the package contents.) Adjust the install name if
the scoped fallback was used.

- [ ] **Step 5: Report contract**

The final report of this plan states: published name, version, repo URL, subpath exports
list, the marked-matrix result, and any deviations from this plan. private-console's
migration run needs those four facts verbatim.

---

## Verification summary

Full-suite gate at the end of every task: `npm run typecheck && npx vitest run` (from
schets root). Final: `npm run build` + `npm pack --dry-run` + smoke install (Task 8).
