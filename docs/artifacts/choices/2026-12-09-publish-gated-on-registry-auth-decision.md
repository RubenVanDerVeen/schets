# Publish gated on registry auth

- Date: 2026-12-09
- Status: active
- Source: docs/artifacts/features/schets/2026-12-09-schets-plugin-report.md (Pending user steps); plan Task 8 step 3

## Choice
0.1.0 was not published: the machine has no npm auth (`npm whoami` returns ENEEDAUTH; no `~/.npmrc`, no `NPM_TOKEN`). The executor stopped rather than falling back to a scoped or private name; no `v0.1.0` tag exists (local and remote tag lists are empty) and the registry smoke is unproven, only the local-tarball smoke is. CI has no publish job by design (publishing stays manual for 0.1.0; a tag-triggered publish workflow is deferred until repeat releases justify the npm-token plumbing), so a tag push is a release marker only.

## Alternatives rejected

- Scoped fallback `@rubenvanderveen/schets` to dodge the auth question: the unscoped name is free and auth is a user credential, not a naming problem.
- Plumbing an npm token into CI now: one-off plumbing before any repeat release exists.

## Revisit when

The user authenticates (`npm login`, or `NPM_TOKEN` plus the registry authToken line) and runs the publish, tag and registry smoke from the report's Pending user steps; record the tag and the registry smoke result then.
