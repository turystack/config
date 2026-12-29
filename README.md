<div align="center">
  <a href="https://tury.dev"><img src="https://tury.dev/logo.svg" alt="Turystack" width="88" height="88" /></a>
  <h1>@turystack/config</h1>
  <p>The Biome, TypeScript and Vitest baseline shared by every Turystack package.</p>
  <p>
    <a href="https://www.npmjs.com/package/@turystack/config"><img src="https://img.shields.io/npm/v/@turystack/config" alt="npm version" /></a>
    <a href="https://github.com/turystack/config/actions/workflows/tests.yml"><img src="https://github.com/turystack/config/actions/workflows/tests.yml/badge.svg?branch=main" alt="Tests" /></a>
    <a href="https://github.com/turystack/config/blob/main/LICENSE"><img src="https://img.shields.io/badge/license-MIT-blue" alt="MIT license" /></a>
  </p>
  <p>
    <a href="https://github.com/turystack/config#readme">Documentation</a> ·
    <a href="https://www.npmjs.com/package/@turystack/config">npm</a> ·
    <a href="https://github.com/turystack/config/issues">Issues</a>
  </p>
</div>

## What it solves

The Turystack baseline: the biome, TypeScript and vitest decisions that do not
depend on where the code runs.

- **One baseline** for the formatter, the strictness flags and the order of the imports.
- **A coverage floor** of 85% per file, on the files the business gate asks a test for.
- **Presets by specifier:** `/biome`, `/tsconfig` and `/vitest`.

## Installation

```bash
pnpm add -D @turystack/config
```

## Presets

```json
{
  "extends": ["@turystack/config/biome"]
}
```

Available: `@turystack/config/biome`, `@turystack/config/tsconfig`,
`@turystack/config/vitest`

## Where it sits

```text
@turystack/config          the root of a monorepo, and the floor under both
├── @turystack/backend-config    APIs, handlers, domains, backend packages
└── @turystack/frontend-config   web applications
```

The root of a monorepo is neither a backend nor a frontend, so it extends this
package directly. A backend package extends `@turystack/backend-config`, a
frontend one `@turystack/frontend-config`, and either may list this package
alongside its own:

```json
{
  "extends": ["@turystack/config/biome", "@turystack/backend-config/biome"]
}
```

The order matters — later entries win — so the kind's configuration comes last.

## What Biome does and does not do with `extends`

Three behaviours decide what can live here, and each was measured rather than
read:

| Shape | What happens |
| --- | --- |
| `extends: ["@turystack/config/biome"]` | applies |
| `extends: ["a", "b"]` | both apply, `b` winning |
| a config reached through `extends` that itself extends another | **ignored, silently** |

The third is why `@turystack/backend-config` does **not** extend this package.
It cannot: Biome reads the nested `extends`, applies none of it, reports no
diagnostic and exits zero — the repository is then formatted with Biome's
defaults and nothing says so. So the two kind packages restate the blocks they
share with this one, and each ships `scripts/check-baseline.mjs`, which fails
their build when a shared block here and there stop matching.

`config`'s own fixture asserts the limitation still holds. If that assertion
ever fails, Biome has started following the chain and the restating can be
replaced by extending.

## Coverage: the floor, on the business scope

```js
import { coverage } from '@turystack/config/vitest'

coverage({ reportsDirectory: 'coverage' })
// 85% per file — branches, functions, lines, statements
```

The provider is Vitest's v8 (`@vitest/coverage-v8`, the project's own), less the
conditions the compiler writes for a decorated class: with
`emitDecoratorMetadata`, each injected class becomes
`typeof X === "undefined" ? Object : X`, a branch nobody wrote and no test can
take.

`coverage()` takes `include` and `exclude` from one place: the business scope
of `@turystack/proof-mode-gates` (`coverageScopeOf`, from
`@turystack/proof-mode-gates/business-scope`), the same list
`gate:business-file-tested` reads. A file the gate asks a test for is a file
the floor measures; a route, a controller, a schema or a module is left out of
both. The package is found from `process.cwd()`: its folder relative to the one
holding `pnpm-workspace.yaml` (`domains/iam`, `apps/console`), or
`packages/<folder>` for a library outside any workspace. Passing `include` or
`exclude` throws — that would be the second list; change the scope in the gate
instead. `pnpm test` (`node --test`) holds the block to that list.

## What belongs here

A decision belongs in this package when it is true of any Turystack TypeScript:
the formatter's shape, the strictness flags, the coverage floor, the order of
the import groups every package shares.

A decision does **not** belong here when it names a path. Biome reads a path
inside a shared configuration relative to the folder that extends it, so a
`plugins` entry written here resolves against the consumer and finds nothing —
which is why the GritQL lists live in the two packages above and are repeated in
each generated project.

Two more shapes decide what a consumer can and cannot undo:

| Key | Through `extends` |
| --- | --- |
| `files.includes`, `overrides` | **concatenated** — what is written here is added to every consumer |
| `assist` › `organizeImports` › `groups` | **replaced** — a consumer that sets it ignores this one entirely |
| everything else | deep-merged, the consumer winning |

So `files.includes` here is the intersection of what the two packages above
already had, and never more: an entry added here appears in every project that
extends either of them.

The import groups name `@repo` as the scope a repository's own packages live
under. A repository generated by the Turystack CLI is scoped by its own name
instead — `@acme/database` — and writes its own `groups` for that reason, which
replaces this one entirely.

## Documentation

This README is the whole reference.

## Development

```bash
pnpm install
pnpm check:fixtures
pnpm test
```

## License

[MIT](https://github.com/turystack/config/blob/main/LICENSE) © Turystack
