# One escape-helper copy, from private-console markdown.ts

- Date: 2026-12-09
- Status: active
- Source: docs/artifacts/features/schets/2026-12-09-schets-plugin-report.md (deviation 2); plan Task 2

## Choice
`escapeHtml` and `escapeAttr` live once in `schets/grammar`, taken from private-console's `markdown.ts` (quotes unescaped in text, `<`/`>` escaped in attributes); both the render and live arms use that copy.

## Alternatives rejected

- private-console's `liveMarkdown.ts` copies (slightly different behavior): keeping both would preserve exactly the drift this extraction exists to kill.

## Revisit when

A sanitisation audit changes the escaping rules; change the one copy, never fork it. Note: two private-console live-editor golden strings changed under this unification (same DOM semantics); its migration must expect them.
