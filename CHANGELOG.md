# Changelog

All notable changes to this project are documented in this file.

The format is based on [Keep a Changelog 1.1.0](https://keepachangelog.com/en/1.1.0/). Commit messages follow [Conventional Commits 1.0.0](https://www.conventionalcommits.org/en/v1.0.0/). Versions follow [SemVer 2.0.0](https://semver.org/spec/v2.0.0.html).

---

## [Unreleased]

## [0.1.1] - 2026-12-16

### Added

- CI workflow (`.github/workflows/ci.yml`): typecheck and unit tests on push and pull request, plus a `marked` peer matrix over majors 15 and 18 proving the `^15 || ^18` peer range. (Landed after the v0.1.0 tag and already announced in the v0.1.0 GitHub release notes; recorded here so no CHANGELOG entry is lost.)

### Fixed

- `schets/plot`: valid-but-non-object plot-fence JSON (`null`, arrays, scalars such as `"x"`, `5`, `true`) now renders the `plot-error` path with visible source instead of a silent empty chart, adopting klad's object-only plot gate (the third klad adoption).

## [0.1.0] - 2026-12-09

Initial extraction of the shared note syntax from private-console and klad.

### Added

- `schets/grammar`: the shared note-syntax grammar: `IMG_SIZE_RE`, `SIZE_SUFFIX_RE`, `CITE_RE`, `PURE_AMOUNT_RE`, `CURVE_COLORS`, the HTML escapes and the safe-subset function compiler (`FnCompiler` + `safeSubsetCompiler`).
- `schets/render`: `createRenderer()`: markdown to sanitised HTML (citation + wikilink chips, KaTeX math with pandoc guards, `{N%}` image widths, `mermaid`/`plot`/`columns` fences), with the injected `resolveImageSrc` hook and the opt-in `features.frontmatterTable` flag (default off).
- `schets/live`: `createLiveMarkdown()`: the live-editor round-trip (markdown to blocks to HTML to markdown); the fence keyword's original spelling rides on `data-lang`, the fence body on `data-src`.
- `schets/mermaid`: the lazy mermaid host: `renderMermaidBlocks()`, `watchMermaid()`, `applyMermaidTheme()`.
- `schets/plot`: the lazy plot host: `renderPlotBlocks()`, `watchPlots()` (2D via function-plot, 3D via plotly.js-gl3d).
- `schets/plot3d`: the 3D surface/line/vector mounts and their option parsers.
- `schets/wikilinks`: the wikilink grammar plus link-index resolution and candidate search.
- `schets/citations`: citation marker parsing, cited-source extraction and URL helpers.
- `fixtures/grammar.json`: the schema-v1 conformance corpus that pins the PDF renderer to the same grammar.

---

[Unreleased]: https://github.com/RubenVanDerVeen/schets/compare/v0.1.1...HEAD
[0.1.1]: https://github.com/RubenVanDerVeen/schets/releases/tag/v0.1.1
[0.1.0]: https://github.com/RubenVanDerVeen/schets/releases/tag/v0.1.0
