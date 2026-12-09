# schets: shared custom note syntax package (design)

Date: 2026-12-09
Status: approved (brainstorm with user, 2026-12-09)
Scope owner: this design governs two implementation plans (mirrored design; this copy
lives in the schets repo):
- `2026-12-09-schets-plugin-plan.md`: build + publish the `schets` package (executed
  in this repo)
- `2026-12-09-private-console-migration-plan.md`: migrate private-console onto schets
  (lives in `/home/ruben/projects/Hobby/private-console/docs/artifacts/features/schets/`,
  executed there)

## Problem

The custom note syntax (columns/mermaid/plot fences, KaTeX math with pandoc guards,
`![alt](src){N%}` width suffix, viewer-file embed chips, citations, wikilinks) is implemented
**three times**: private-console viewer (`frontend/src/lib/markdown.ts`), private-console live
editor (`frontend/src/lib/liveMarkdown.ts`), private-console PDF export
(`backend/pdf_render.py`, Python mirror), plus a **fourth partial copy** in klad
(`src/render.ts` + `src/rich-blocks.ts`). The copies are already drifting: klad fixed
multiline `$$…$$` inline math; HC didn't. `IMG_SIZE_RE`, fence tokenizers, `CURVE_COLORS`,
escape helpers and the wikilink/citation regexes exist in 3–4 copies each. Every syntax
tweak must currently be made per-project.

Future: the custom math engine (**matrium**, `~/projects/Tools/matrium`, Rust, built for
embedding) becomes the plot `fn` evaluator inside this syntax.

## Goals

1. **One public, MIT-licensed npm package**, working name `schets` (Dutch: sketch), that
   owns the syntax: grammar, rendered output, lazy render hosts, live-editor round-trip.
2. private-console (Svelte + BFF) and klad (Tauri + vanilla TS) both consume it; klad gains
   3D plot rendering through it (user requirement).
3. **A single fn-compiler seam in `schets/grammar`** so matrium (WASM) can later replace
   the safe-subset evaluator in one place, globally (per the one-grammar constraint),
   without rewriting hosts, renderer, or serializer.
4. **PDF export parity via shared conformance fixtures**: schets ships a grammar fixture
   corpus; `pdf_render.py` (which stays Python) is pinned to it by pytest. One grammar,
   all renderers.
5. Public repo, versioned releases (semver + Keep-a-Changelog), npm publish from tags.

## Non-goals (this effort)

- klad migration (follow-up run: swap `src/render.ts`/`src/rich-blocks.ts` for schets,
  bump marked 15→18, adopt plotly 3D plots).
- matrium integration itself (only the compiler interface is carved out now).
- Replacing `pdf_render.py`'s rendering pipeline (WeasyPrint, static plot SVG stay; only
  its grammar regexes become fixture-pinned).
- klad's Typst preview, Tauri specifics, HC's pdf.js viewer mounting (`pdfAuto`).

## Carried constraints (from docs/artifacts/choices/ + AGENTS.md invariants)

- **One grammar, all renderers** (2026-10-22-plot-2d-shared-grammar-decision, active):
  the safe-subset expression grammar is shared by 2D viewer, 3D viewer and PDF export.
  In schets this grammar lives once, in `grammar.ts`. A compiler swap (matrium) must
  happen for **all** consumers together, never per-renderer.
- **3D plot parity** (2026-10-13-3d-plot-lines-vectors-renderer-decision, active):
  symmetric `[16, 500]` sample clamp for line/vector types across viewer + PDF;
  plotly scatter3d/cone in the viewer.
- **Citation grammar is one regex, both sides** (AGENTS.md hard invariant):
  `\[(local|session|web):([^\]]+)\]`: schets' export must stay byte-compatible with
  `backend/research.py`. No variants.
- **Wikilink grammar is one regex, both sides** (AGENTS.md invariant):
  `backend/notelinks.py` ↔ `frontend/src/lib/wikilinks.ts` ↔ `pdf_render.py`. schets
  exports the frontend side; the Python mirrors stay and are fixture-pinned.
- **Lazy display deps** (2026-12-01-ink-notes-format-decision context): mermaid,
  function-plot, plotly, katex load via dynamic import. schets keeps this pattern:
  klad's bundle never pays for plotly until it renders a 3D plot.

## Architecture

Single npm package, subpath exports, framework-agnostic (no Svelte, no Tauri imports;
Svelte actions are plain `(node) => {destroy}` functions, which schets' watchers are).

| Subpath | Ported from | Responsibility |
|---|---|---|
| `schets/grammar` | new extraction | Regexes (`IMG_SIZE_RE`, `SIZE_SUFFIX_RE`, `CITE_RE`, `PURE_AMOUNT_RE`), `CURVE_COLORS`, escape helpers, `FnCompiler` interface + safe-subset default (`compileSurfaceFn`, `rewriteExprToMath`) |
| `schets/render` | `markdown.ts` | `createRenderer(opts)` → `renderMarkdown` (cached, sanitized) + `renderDocMarkdown(md, baseDir)` (image-URL rewrite pass) |
| `schets/live` | `liveMarkdown.ts` | `createLiveMarkdown(hooks)` → parse/serialize round-trip, atomic blocks, byte-identical `data-src` round-trip. Kills the module-global `setNoteDir` (state lives in the instance) |
| `schets/mermaid` | `mermaid.ts` | `renderMermaidBlocks`, `invalidateRenderedMermaid`, `mermaidThemeFor`, `applyMermaidTheme(theme)`, `watchMermaid(node)` (observer; usable as a Svelte action) |
| `schets/plot` | `plot.ts` | `renderPlotBlocks(root)`, `watchPlots(node)`; 2D host, legend chips, chevron toggle |
| `schets/plot3d` | `plot3d.ts` | surface/line/vector parse + plotly mounts; `compileSurfaceFn` re-exported from grammar |
| `schets/wikilinks` | `wikilinks.ts` | wholesale port (pure module: match, resolution, autocomplete, candidates) |
| `schets/citations` | `citations.ts` | wholesale port (segmentation, web-URL helpers, `citedSourcesFromText`); owns the `CitedSource` type |
| `schets/fixtures/grammar.json` | new | conformance corpus (below) |

Klad's `src/render.ts` / `src/rich-blocks.ts` are **divergence references**, not port
targets, except two adoptions: the multiline `$$` fix and the frontmatter-table render
extension (opt-in `features.frontmatterTable`, default off; HC never enables it).

### API sketch (contract; exact names pinned by the plan's Interfaces blocks)

```ts
// schets/grammar
export const IMG_SIZE_RE: RegExp;
export const SIZE_SUFFIX_RE: RegExp;
export const CITE_RE: RegExp;        // /\[(local|session|web):([^\]]+)\]/g; research.py twin.
                                     // One pattern, two flag forms: the /g loop form lives here;
                                     // render's inline tokenizer derives an anchored form from
                                     // the same source (new RegExp("^" + CITE_RE.source)).
export const PURE_AMOUNT_RE: RegExp; // anchored ^\d+([.,]\d+)*$; math inline guards
export const CURVE_COLORS: readonly string[];
export function escapeHtml(s: string): string;
export function escapeAttr(s: string): string;
export interface FnCompiler {
  compile(expr: string, variables: readonly string[]): ((...vals: number[]) => number) | null;
}
export const safeSubsetCompiler: FnCompiler; // wraps compileSurfaceFn, the single default
                                             // matrium later replaces, in one place
export function compileSurfaceFn(expr: string, variables?: readonly string[]): ((x: number, y: number) => number) | null;
export function rewriteExprToMath(expr: string, variables?: string[]): string; // 2D path: string
                                             // rewriter feeding function-plot's string fn

// schets/render
export interface RenderOptions {
  resolveImageSrc?: (src: string, docDir: string, kind: "note" | "artifact") => string;
  features?: { frontmatterTable?: boolean }; // klad-only feature, default off.
  // math (inline+block), columns, mermaid+plot fences, {N%} image size, citation +
  // wikilink chips: always on (part of the syntax).
}
export function createRenderer(opts?: RenderOptions): {
  renderMarkdown(md: string): string;              // 500-entry LRU cache, DOMPurify-sanitized
  renderDocMarkdown(md: string, baseDir: string): string; // cached render + per-baseDir img rewrite via hook
}

// schets/live
export interface LiveHooks {
  resolveImageSrc: (src: string, docDir: string, kind: "note" | "artifact") => string;
  isViewerPath: (path: string) => boolean;   // HC injects noteFiles.isViewerPath
  viewerKind: (path: string) => string;      // HC injects noteFiles.viewerKind
}
export function createLiveMarkdown(hooks: LiveHooks): {
  setNoteDir(dir: string): void;             // instance state, not a module global
  parseMarkdown(md: string): Block[];
  blocksToHtml(blocks: Block[]): string;
  htmlToMarkdown(html: string): string;
  renderInline(src: string): string;
  blockElement(block: Block): HTMLElement;
  detectBlockKind(text: string): BlockKind;
  headingFromPrefix(line: string): BlockKind | null;
}; // Block, BlockKind types exported

// schets/mermaid, schets/plot: see table; watchMermaid/watchPlots are
// MutationObserver-based (node: HTMLElement) => { destroy(): void }, Svelte-action shaped.
```

App-side injection (what stays out of schets):
- HC: `images.resolveImageSrc` (BFF `/api/note/file`, `/api/artifact` URLs), citation chip
  click resolution (DocViewer), wikilink index building (`notelinks.py` + notes store),
  `pdfAuto`/pdf.js mounting, attachments-block parsing, the 500-entry render cache stays
  **in** schets (it is app-agnostic), `noteFiles` API client.
- klad (later): `convertFileSrc` wrapper as `resolveImageSrc`, its CodeMirror editor, Typst.

## Behavior unifications (deliberate changes vs one or both current implementations)

1. **Multiline `$$…$$` inline math allowed** (klad's fix adopted; HC render + live editor
   currently reject newlines). HC tests updated during migration. This closes HC's known
   limitation (liveMarkdown.ts "ponytail" comment).
2. **Fence detection case-insensitive on both sides** (render is lenient `/i` today, live
   editor strict). Round-trip stays byte-identical because the raw fence text lives in
   `data-src`. Serializer canonicalizes nothing; it round-trips the raw string.
3. **DOMPurify `ADD_ATTR` union**: `data-src`, `data-size`, `data-latex`, `data-kind`,
   `data-id`, `data-file-src`, `mathvariant`, `stretchy`, `encoding` (+ whatever the ports
   prove they need; union of HC + klad lists).
4. **`PURE_AMOUNT_RE` anchored** `^\d+([.,]\d+)*$` once, in grammar. The Python side's
   `_MATH_AMOUNT_RE` is non-anchored but its only call site uses `.fullmatch`, already
   equivalent. Fixtures pin this; no Python alignment is needed here.
5. **`CURVE_COLORS` exported once** (grammar): today 3 copies (plot3d.ts, klad
   rich-blocks.ts, pdf_render.py). Python mirror stays, fixture-pinned.
6. **Regex drift fixes flow to Python**: any fixture mismatch in `pdf_render.py` is fixed
   on the Python side during HC migration, not by forking the grammar in schets.

## Dependency strategy

- **peerDependencies**: `marked ^15.0.0 || ^18.0.0` (klad 15, HC 18; CI tests both),
  `marked-katex-extension ^5.1.0`, `katex ^0.18.0`, `dompurify ^3.4.0`.
- **mermaid, function-plot, plotly.js-gl3d-dist-min**: NOT optionalDependencies (npm
  would auto-install them into every consumer). They are schets devDependencies (its own
  suite runs against the real libraries, mirroring HC's `plot.render.test.ts` pattern) and
  load via lazy dynamic import at runtime; consumers install the ones they use, bundles
  only pay per feature. README documents this.
- TypeScript ~6.0, ESM only, `dist/` build via tsc, `files: ["dist", "fixtures"]`.

## Conformance fixtures (PDF mirror strategy)

`schets/fixtures/grammar.json`: schema v1, sections: `imgSize`, `wikilink`, `citation`,
`fenceOpen` (mermaid|plot|columns), `columnsSplit`, `mathAmount`, `plotToken`
(safe-subset accept/reject), `curveColors`. Each entry: input + expected match/no-match +
capture groups. Authored from the ported test suites' representative cases; consumed by
(a) schets' own tests, (b) HC's new `tests/test_pdf_render_grammar.py`, which reads
`frontend/node_modules/schets/fixtures/grammar.json` directly (no vendoring, no sync
script; one source of truth). Python asserts its mirrors (`_IMG_WIDTH_RE`,
`_WIKILINK_LOCAL_RE`, `_CUSTOM_FENCE_OPEN_RE`, `_COL_SPLIT_RE`, `_MATH_AMOUNT_RE`,
`_PLOT_TOKEN_RE`, `_CURVE_COLORS`) agree on every fixture entry; skip gracefully when
node_modules is absent.

Fixtures assert **grammar parity** (match decisions + captures), not HTML parity; the
Python renderer intentionally produces different output (static SVG vs plotly).

## matrium hook (future)

`FnCompiler` + `safeSubsetCompiler` in grammar is the seam, deliberately the ONLY seam:
nothing injects a compiler today. All consumers (render, hosts, serializer, PDF mirror
via fixtures) go through grammar's safe-subset implementation. When matrium lands: it
implements `FnCompiler` (WASM for the browser, native/pyo3 for `pdf_render.py`), and the
swap happens **in grammar, in one change, globally**, which is exactly what the
one-grammar choice demands. No per-host, per-call injection options exist by design.

## Repo, license, publishing

- Repo `~/projects/Tools/schets`, public on GitHub (`RubenVanDerVeen/schets`), MIT
  (Copyright 2026 Ruben van der Veen, sole author of both source repos, so the port is
  clean). **npm name risk:** `schets` may be taken; fallback `@rubenvanderveen/schets`.
  Decide at scaffold time (`npm view schets`); the schets plan's final report must state
  the published name + version.
- Versioning: `package.json` semver, initial **0.1.0** (pre-1.0 churn expected; the user
  plans further syntax expansion), Keep-a-Changelog CHANGELOG.md, Conventional Commits
  (commit-msg hook), AGENTS.md per project-standardization (small tier). **Publishing is
  manual for 0.1.0** (`npm publish --access public` from the repo after the suite is
  green + tag push); a tag-triggered publish workflow is deferred until repeat releases
  justify the npm-token plumbing.
- Side note (out of scope): klad itself has no LICENSE; extracting its code into the MIT
  schets package is fine (sole author), but klad should get its own LICENSE at its
  migration.

## Adoption phasing

1. **schets** (separate planner, new repo): scaffold → port modules + tests → fixtures →
   CI (marked 15 + 18 matrix) → publish 0.1.0. Read-only wrt. private-console + klad.
2. **private-console** (this repo, after schets is published): lib files become thin
   adapters over schets subpaths (consumers unchanged), pdf_render grammar conformance
   tests, catalog updates. Unversioned repo: no bump, CHANGELOG entry only.
3. **klad** (follow-up): swap render/rich-blocks for schets, marked 18, 3D plots on.

## Risks

- **marked 15 vs 18 extension API drift**: mitigated by the CI matrix; if incompatible,
  peer range narrows to 18 and klad bumps marked during its migration (recorded decision).
- **npm name taken**: scoped fallback.
- **liveMarkdown port is the largest surface** (~800 lines); mitigated by porting its
  1137-line test suite wholesale; round-trip byte-identity is already pinned by tests.
- **pdf_render grammar drift on fixture adoption**: expected, that's the point; Python
  side fixes are small regex alignments.
- **Two planners, one contract**: the schets plan and HC plan share this design doc as
  the single contract; API names above are binding for both.
