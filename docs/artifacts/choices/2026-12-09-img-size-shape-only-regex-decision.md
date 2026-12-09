# IMG size regex pins shape only

- Date: 2026-12-09
- Status: active
- Source: docs/artifacts/features/schets/2026-12-09-schets-plugin-report.md (deviation 3)

## Choice
`IMG_SIZE_RE` and `SIZE_SUFFIX_RE` pin the `{N%}` shape only; the `0 < pct <= 100` range guard lives with the render/live consumers, exactly as in private-console.

## Alternatives rejected

- Baking the range into the regex: `{450%}` would stop matching at the grammar level, breaking byte-parity with the private-console sources and the fixture contract (the corpus asserts shape, consumers assert value).

## Revisit when

The grammar ever owns value validation for all consumers at once; that is a one-grammar change and must be coordinated with the Python mirror and the fixture corpus.
