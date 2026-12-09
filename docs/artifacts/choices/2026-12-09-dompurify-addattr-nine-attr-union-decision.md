# DOMPurify ADD_ATTR is the design's 9-attribute union

- Date: 2026-12-09
- Status: active
- Source: docs/artifacts/features/schets/2026-12-09-schets-shared-syntax-design.md (behavior unification 3); report deviation 5

## Choice
The render arm's DOMPurify `ADD_ATTR` is exactly the design's nine attributes: `data-src`, `data-size`, `data-latex`, `data-kind`, `data-id`, `data-file-src`, `mathvariant`, `stretchy`, `encoding` (verified in `src/render.ts`).

## Alternatives rejected

- The union of the private-console and klad source lists: both carried `target`, which the design's explicit union omits, so raw-HTML `<a target="_blank">` is stripped. Flagged for private-console's migration to watch.

## Revisit when

A consumer proves it needs `target` (or anything else): add it to the union deliberately, with a test, never by merging the old source lists wholesale.
