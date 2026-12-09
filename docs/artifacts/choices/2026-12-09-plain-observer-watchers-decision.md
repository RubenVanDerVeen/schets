# Watchers are plain observer functions

- Date: 2026-12-09
- Status: active
- Source: docs/artifacts/features/schets/2026-12-09-schets-shared-syntax-design.md (Architecture, API sketch); plan Task 5

## Choice
`watchMermaid` and `watchPlots` are plain `(node: HTMLElement) => { destroy(): void }` MutationObserver functions (Svelte-action shaped); schets carries no framework types or imports.

## Alternatives rejected

- Svelte `Action`-typed exports: would drag Svelte into a framework-agnostic package.
- Class-based host controllers: more public API surface for no consumer benefit.

## Revisit when

schets ships first-party framework bindings (for example a `@schets/svelte` package); until then the plain shape is the contract both Svelte and vanilla hosts call.
