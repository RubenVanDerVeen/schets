# Mermaid theme is a parameter, not document state

- Date: 2026-12-09
- Status: active
- Source: docs/artifacts/features/schets/2026-12-09-schets-plugin-report.md (deviation 7); plan Task 5

## Choice
`applyMermaidTheme(theme: MermaidTheme)` takes the theme as an argument; reading `document.documentElement[data-theme]` stays with the consumer, which calls `applyMermaidTheme(mermaidThemeFor(dataset.theme))` on theme flips. Default theme until told otherwise: `default`.

## Alternatives rejected

- Keeping private-console's internal `document.documentElement[data-theme]` observation: couples a framework-agnostic host to one app's DOM convention and breaks non-browser hosts.

## Revisit when

schets ever owns theme state or exposes a theme subscription; consumers that never flip themes can ignore this entirely.
