import { existsSync } from 'node:fs'
import { basename, dirname, relative, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'

import { coverageScopeIn } from '@turystack/proof-mode-gates/coverage-scope'

/**
 * The parts of a test configuration that do not depend on where the code runs.
 *
 * A backend and a frontend disagree about the environment and the plugins.
 * They do not disagree about the floor, nor about which files it holds: when
 * the number lived in two files it was one edit away from meaning two
 * different things, and so were the lists.
 */

export const FLOOR = 85

const COVERAGE_PROVIDER = fileURLToPath(
	new URL('./vitest.coverage.js', import.meta.url),
)

/** The file that makes a directory the root of a Turystack monorepo. */
const WORKSPACE_MARKER = 'pnpm-workspace.yaml'

/**
 * The folder holding `pnpm-workspace.yaml`, walking up from `from`; `undefined`
 * outside a workspace.
 */
export function workspaceRootOf(from = process.cwd()) {
	let current = resolve(from)

	for (;;) {
		if (existsSync(resolve(current, WORKSPACE_MARKER))) {
			return current
		}

		const parent = dirname(current)

		if (parent === current) {
			return undefined
		}

		current = parent
	}
}

/**
 * The package Vitest runs in, relative to the workspace root, with `/`:
 * `domains/iam`, `apps/console`. A library outside any workspace (its own
 * repository) is read as the package it is, `packages/<folder>`.
 */
export function packagePathOf(cwd = process.cwd()) {
	const root = workspaceRootOf(cwd)

	if (!root) {
		return `packages/${basename(resolve(cwd))}`
	}

	return relative(root, resolve(cwd)).split(sep).join('/')
}

/**
 * What the floor holds in this package: the business scope of
 * `@turystack/proof-mode-gates`, the one list `gate:business-file-tested`
 * reads too. A file the gate asks a test for is a file the floor measures,
 * and one it leaves out (a route, a controller, a schema, the module wiring)
 * the floor leaves out — there is no second list to drift from it. That
 * includes the files the gate exempts as declaration-only (backend `TST-19`),
 * read from their code by the same function, never from their name.
 */
export function businessScope(cwd = process.cwd()) {
	return coverageScopeIn(resolve(cwd), packagePathOf(cwd))
}

/**
 * The coverage block every Turystack package is held to.
 *
 * `include` and `exclude` are the business scope's and nothing else: a preset
 * or a project that names its own is refused, because that is exactly the
 * second list. Change the scope in `@turystack/proof-mode-gates` instead, and
 * the gate moves with it. `overrides` is merged on top for everything else
 * (the reports directory, `thresholds: undefined` for a level whose floor
 * holds on the sum).
 */
export function coverage({ cwd, exclude, include, ...overrides } = {}) {
	if (exclude !== undefined || include !== undefined) {
		throw new Error(
			'coverage(): include and exclude come from the business scope of @turystack/proof-mode-gates (business-scope), the list gate:business-file-tested reads; change it there, not here',
		)
	}

	const scope = businessScope(cwd)

	return {
		// Naming the sources is what puts a file with no test in the report at
		// all. Without it Vitest measures only what a test imported, so the file
		// nobody tested is not at 0% — it is absent, and the average of what
		// remains looks healthy.
		include: scope.include,
		exclude: scope.exclude,
		// Vitest's v8 provider, less the conditions the compiler writes for a
		// decorated class (`vitest.coverage.js`).
		customProviderModule: COVERAGE_PROVIDER,
		provider: 'custom',
		reporter: ['text', 'json-summary', 'json'],
		thresholds: {
			branches: FLOOR,
			functions: FLOOR,
			lines: FLOOR,
			// Per file, not across the project. A repository at 100% and an
			// operation at nothing average to a number that passes, and the
			// operation is the half that decides.
			perFile: true,
			statements: FLOOR,
		},
		...overrides,
	}
}
