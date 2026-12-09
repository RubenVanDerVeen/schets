# schets

schets (Dutch: sketch) is a framework-agnostic TypeScript package that owns the custom note syntax shared by [private-console](https://github.com/RubenVanDerVeen/private-console) and [klad](https://github.com/RubenVanDerVeen/klad): columns, mermaid and plot fences, KaTeX math with pandoc guards, `![alt](src){N%}` image width suffixes, citations, and wikilinks. It ships the grammar, the markdown renderer, the lazy render hosts, and a live-editor round-trip, so every consumer renders one syntax identically.

Extracted from both source repos: the grammar used to live in 3-4 copies per project and was already drifting. schets is the single owner: one regex set, one curve palette, one safe-subset expression grammar, one round-trip contract.

MIT licensed, Copyright 2026 Ruben van der Veen (sole author of both source repos, so the port is clean). Framework-agnostic TypeScript, ESM only: no Svelte, no Tauri, no DOM framework.

Project standards: [STANDARDS.md](STANDARDS.md) (naming, commits, branches, changelog, SemVer 2.0.0).

## Install

```bash
npm install schets
```

schets is a library, not an app. It has **no runtime dependencies** of its own: the packages below are either peers the host already owns or optional features the host installs.

### Dependency model

| Package | Why | Install it when |
| --- | --- | --- |
| `marked` (`^15.0.0 \|\| ^18.0.0`) | the markdown parser the renderer is built on | always (render arm) |
| `marked-katex-extension` (`^5.1.0`) | KaTeX block math | always (render arm) |
| `katex` (`^0.18.0`) | math rendering | always (render arm + live arm) |
| `dompurify` (`^3.4.0`) | HTML sanitising | always (render arm) |
| `mermaid` | diagram rendering | you use ` ```mermaid ` fences |
| `function-plot` | 2D plots | you use ` ```plot ` fences with 2D curves |
| `plotly.js-gl3d-dist-min` | 3D surfaces / lines / vectors | you use ` ```plot ` fences with a `"type": "surface" \| "line" \| "vector"` payload |

The first four are `peerDependencies`. The last three are **not** dependencies at all: the hosts lazy-import them at runtime (`import("mermaid")`, `import("function-plot")`, `import("plotly.js-gl3d-dist-min")`), so the heavy library loads on the first diagram/plot, never at boot. Consumers install the ones they actually use, and a bundle pays only for the features it ships.

## Modules

Eight subpath exports, each one a small surface:

| Export | What you get |
| --- | --- |
| `schets/grammar` | the shared regexes (`IMG_SIZE_RE`, `SIZE_SUFFIX_RE`, `CITE_RE`, `PURE_AMOUNT_RE`), `CURVE_COLORS`, the HTML escapes, the safe-subset expression compiler |
| `schets/render` | `createRenderer()`: markdown → sanitised HTML |
| `schets/live` | `createLiveMarkdown()`: markdown → blocks → HTML → markdown (the editor round-trip) |
| `schets/mermaid` | `renderMermaidBlocks()`, `watchMermaid()`, `applyMermaidTheme()` |
| `schets/plot` | `renderPlotBlocks()`, `watchPlots()` (2D + 3D routing) |
| `schets/plot3d` | `mountSurface()`, `mountLine()`, `mountVector()`, the 3D option parsers |
| `schets/wikilinks` | `matchWikilink()`, link-index resolution, candidate search |
| `schets/citations` | `renderCitations()`, cited-source extraction, URL helpers |

## Quick starts

### Render markdown

```ts
import { createRenderer } from "schets/render";

const { renderMarkdown, renderDocMarkdown } = createRenderer({
  // Optional: rewrite a relative image src into a fetchable URL.
  // Undefined ⇒ the src passes through unchanged.
  resolveImageSrc: (src, docDir, kind) =>
    kind === "note"
      ? `/api/note/file?path=${encodeURIComponent(`${docDir}/${src}`)}`
      : src,
});

el.innerHTML = renderMarkdown(md);                    // chat / note markdown
el.innerHTML = renderDocMarkdown(md, "research/d1");   // artifact: relative srcs rewritten
```

The renderer owns its own marked instance, extension set and a 500-entry render cache. The syntax is always on: citation + wikilink chips, math, columns, `mermaid`/`plot` fences, `{N%}` image widths.

`features.frontmatterTable` is the one opt-in flag, and it is **off by default** (it is a klad-only feature). With it off, a yaml frontmatter block stays plain text; with it on, the key/value pairs render as a `<table class="frontmatter">`:

```ts
const { renderMarkdown } = createRenderer({
  features: { frontmatterTable: true },
});
```

**Sanitising.** Every rendered document goes through DOMPurify. On top of DOMPurify's defaults (which keep `data-*` carriers such as `data-kind`, `data-id`, `data-wl-target`, `data-wl-heading`, `data-wl-label`, `data-src`, `data-size`, `data-latex`, `data-file-src`), the render arm's allow-list adds the KaTeX MathML attributes `mathvariant`, `stretchy` and `encoding`; those three are the only non-`data-*` attributes the allow-list carries.

### Live editor round-trip

```ts
import { createLiveMarkdown } from "schets/live";

const live = createLiveMarkdown({
  resolveImageSrc: (src, docDir) => `/api/note/file?path=${encodeURIComponent(`${docDir}/${src}`)}`,
  isViewerPath: (p) => /\.(pdf|xlsx|xls)$/i.test(p),
  viewerKind: (p) => (p.toLowerCase().endsWith(".pdf") ? "pdf" : "sheet"),
});

live.setNoteDir("notes");
editor.innerHTML = live.blocksToHtml(live.parseMarkdown(md));
const saved = live.htmlToMarkdown(editor.innerHTML); // back to markdown, byte-identical
```

The three hooks are the app-side helpers the host injects (image URLs, viewer files). Everything else (blocks, chips, fences, math) is schets'.

**Fence keyword round-trip.** The live editor keeps the fence keyword's *original spelling* on a `data-lang` attribute of the fence host block; the fence body stays in `data-src`. A ` ```MERMAID ` fence therefore round-trips byte-identically instead of being canonicalised to ` ```mermaid `. The host divs are `div.mermaid`, `div.plot` and `div.md-columns`.

### Render hosts (action-shaped watchers)

```ts
import { watchMermaid } from "schets/mermaid";
import { watchPlots } from "schets/plot";

const mermaid = watchMermaid(appFrame); // renders now + on every subtree mutation
const plots = watchPlots(appFrame);

// later
mermaid.destroy();
plots.destroy();
```

Both return `{ destroy() }`, the same shape as a Svelte action, so a Svelte host can use them as `use:` actions and a vanilla host can call them directly. One observer on the app frame covers every render site (chat transcripts, artifact docs, panels, the editor). Both debounce on a trailing edge, so a streaming transcript that swaps `innerHTML` per chunk does not flicker the chart.

` ```plot ` payloads carrying a `"type"` discriminator (`"surface"`, `"line"`, `"vector"`) route to the 3D host (`plotly.js-gl3d`); everything else routes to the 2D host (`function-plot`). A failing render degrades to the visible source, no data loss.

Mermaid theming is the caller's business: `applyMermaidTheme("dark" | "default")` re-initialises and redraws every diagram that kept its source.

## The fn-compiler seam

```ts
import { safeSubsetCompiler, type FnCompiler } from "schets/grammar";

const compiler: FnCompiler = safeSubsetCompiler;
compiler.compile("x^2 + y^2", ["x", "y"]); // ((x, y) => number) | null
```

`FnCompiler` is the seam a host implements to evaluate a plot expression. `safeSubsetCompiler` is the single default: a whitelisted subset (`sin`, `cos`, `tan`, `sqrt`, `log`, … plus `pi`, `tau`, `e`), implicit multiplication (`2x`), and `^` as the power operator. Anything outside the subset compiles to `null`, and the caller keeps the raw string.

The seam is deliberately the **only** seam: there is no per-host or per-call compiler injection, by design. When **matrium** (the Rust math engine, planned as WASM for the browser and native/pyo3 for the PDF renderer) lands, it implements `FnCompiler`, and the swap happens in `grammar`, in one change, globally. Hosts, renderer and serializer stay untouched, exactly as the one-grammar rule demands.

## Conformance fixtures (PDF parity)

`fixtures/grammar.json` (schema `version: 1`) ships in the npm tarball. It is the contract that pins the PDF renderer to the same grammar as the browser:

| Section | Asserts |
| --- | --- |
| `imgSize` | `![alt](src){N%}`: match + `alt`/`src`/`pct` captures |
| `wikilink` | `[[target(#head)?(|label)?]]`: match + `target`/`head`/`label` captures |
| `citation` | `[kind:id]`: match + `kind`/`id` captures |
| `fenceOpen` | which fence openers exist (`mermaid`, `plot`, `columns`), case-insensitively |
| `columnsSplit` | how a columns body splits on `\|\|`-only lines |
| `mathAmount` | which bodies are pure amounts (and must stay literal) |
| `plotToken` | which expressions the safe subset accepts |
| `curveColors` | the curve palette, exactly |

schets asserts its own corpus (`src/fixtures.test.ts`). A Python mirror consumes the very same file: private-console's `tests/test_pdf_render_grammar.py` reads `frontend/node_modules/schets/fixtures/grammar.json` directly (no vendoring, no sync script, one source of truth) and asserts that its mirrors (`_IMG_WIDTH_RE`, `_WIKILINK_LOCAL_RE`, `_CUSTOM_FENCE_OPEN_RE`, `_COL_SPLIT_RE`, `_MATH_AMOUNT_RE`, the safe-subset fn compiler, `_CURVE_COLORS`) agree with every entry. The test skips gracefully when `node_modules` is absent.

The corpus asserts **grammar parity** (match decisions + captures), not HTML parity: the PDF renderer intentionally produces different output (static SVG vs plotly). A mismatch is fixed on the Python side during the private-console migration, never by forking the grammar in schets.

## Versioning

- SemVer 2.0.0. `package.json`'s `version` is the canonical source; no other file carries the version.
- Before 1.0: `0.X+1.0` may break; `0.X.Y+1` is fix-only.
- Releases are tagged `v*` (CI runs on push and on pull requests).
- Publishing is **manual** for 0.1.0: `npm publish --access public` from a clean tree after the suite is green. A tag-triggered publish workflow comes later, when repeat releases justify the npm-token plumbing.
- Every user-visible change lands in [`CHANGELOG.md`](CHANGELOG.md) (Keep a Changelog 1.1.0). Commit messages follow Conventional Commits 1.0.0.

## AI assistance

- **AI involvement:** AI-driven
  <!-- human-written | AI-assisted | AI-driven | fully vibecoded -->
- **Method:** AI work is organized and professionally executed via a personal
  skill system: brainstorm > spec > plan > subagent execution > review.
  See the [skills repo](https://github.com/RubenVanDerVeen/skills) and
  [how the workflow is organized](https://github.com/RubenVanDerVeen/skills/blob/main/docs/workflows/workflow.md).
