# Node-loadable, test-free dist

- Date: 2026-12-09
- Status: active
- Source: docs/artifacts/features/schets/2026-12-09-schets-plugin-report.md (deviation 15, commit 1abade5)

## Choice
`dist/` must import under plain Node ESM and ship no tests: `module`/`moduleResolution` are `nodenext`/`nodenext`, every relative source import carries an explicit `.js` suffix, a separate `tsconfig.build.json` excludes `src/**/*.test.ts` from `npm run build` (typecheck still covers tests), and vitest explicitly excludes `dist/**`.

## Alternatives rejected

- `moduleResolution: bundler` with extensionless relative imports (the plan's scaffold default): emits a dist that only bundlers resolve; plain Node could load `grammar.js` but nothing that imports across modules.
- One tsconfig with `include: ["src"]` for both typecheck and build: compiles `*.test.ts` into `dist/` and into the npm tarball.

## Revisit when

A bundler (tsup, esbuild, rollup) takes over dist emission, or the tests move out of `src/`; revisit the suffix rule and the tsconfig split together with that change.
