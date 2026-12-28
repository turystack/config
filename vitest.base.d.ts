import type { ViteUserConfig } from 'vitest/config'

type Coverage = NonNullable<NonNullable<ViteUserConfig['test']>['coverage']>

/**
 * The coverage floor every Turystack package is held to.
 */
export declare const FLOOR: number

/**
 * The folder holding `pnpm-workspace.yaml`, walking up from `from`
 * (`process.cwd()` by default); `undefined` outside a workspace.
 */
export declare function workspaceRootOf(from?: string): string | undefined

/**
 * The package Vitest runs in, relative to the workspace root: `domains/iam`.
 * Outside a workspace, `packages/<folder>`.
 */
export declare function packagePathOf(cwd?: string): string

/**
 * `coverage.include` and `coverage.exclude` for the package: the business
 * scope of `@turystack/proof-mode-gates`, the list
 * `gate:business-file-tested` reads, plus each file that gate exempts as
 * declaration-only (backend `TST-19`), by path.
 */
export declare function businessScope(cwd?: string): {
	exclude: string[]
	include: string[]
}

/**
 * The coverage block every Turystack package is held to: the floor, per
 * file, on the business scope. `include` and `exclude` are refused — they
 * come from the scope alone; `overrides` is merged on top for the rest.
 * `cwd` is the package folder, `process.cwd()` by default.
 */
export declare function coverage(
	overrides?: Omit<Partial<Coverage>, 'exclude' | 'include'> & {
		cwd?: string
	},
): Coverage
