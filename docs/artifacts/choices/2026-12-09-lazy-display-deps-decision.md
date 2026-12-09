# Display libraries stay lazy imports, never dependencies

- Date: 2026-12-09
- Status: active
- Source: docs/artifacts/features/schets/2026-12-09-schets-shared-syntax-design.md (Dependency strategy); README.md

## Choice
`mermaid`, `function-plot` and `plotly.js-gl3d-dist-min` are schets devDependencies only and load via lazy dynamic import at runtime; consumers install the ones they use and a bundle pays only for the features it ships.

## Alternatives rejected

- `optionalDependencies`: npm auto-installs them into every consumer, which is exactly the bloat the lazy pattern exists to avoid.
- Hard dependencies: every consumer pays for plotly at install time and boot.

## Revisit when

A bundler-agnostic lazy-import contract breaks (for example a plotly ESM change) or a consumer survey shows nearly everyone uses all three libraries anyway.
