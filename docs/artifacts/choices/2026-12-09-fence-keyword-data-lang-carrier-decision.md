# Fence keyword round-trips on data-lang

- Date: 2026-12-09
- Status: active
- Source: docs/artifacts/features/schets/2026-12-09-schets-plugin-report.md (deviations 11, 12; ponytail deferral)

## Choice
The live serializer reads one extra attribute, `data-lang`, on fence host blocks so a case-insensitive ```` ```MERMAID ```` fence round-trips byte-identically; `Block.lang?: string` carries the original spelling only when it differs from canonical. The content carriers (`data-src`, `data-file-src`, `data-latex`) are unchanged and the serializer still never descends into mounted children.

## Alternatives rejected

- Canonicalising the keyword to lowercase on round-trip: loses the user's keystrokes in the editor, violating the byte-identical round-trip contract.
- Emitting `data-lang` from the render arm too: unnecessary; the render arm is one-way, never feeds `htmlToMarkdown`, and its output carries no `data-kind` either.

## Revisit when

The render arm ever needs round-tripping, or the one-extra-attribute-per-fence ceiling matters; then reuse the same carrier in the render arm, whose DOMPurify ADD_ATTR union would need `data-lang`.
