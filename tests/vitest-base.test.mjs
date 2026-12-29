/**
 * The coverage block reads the business scope of `@turystack/proof-mode-gates`
 * — the list `gate:business-file-tested` reads — and no list of its own.
 *
 * Runs on `node --test`: this package ships configuration, and its only
 * dependencies are the scope it reads and the biome its fixture is proved
 * against.
 */

import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, realpathSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, it } from 'node:test'

import {
	BUSINESS_SCOPE,
	coverageScopeOf,
	matchesGlob,
} from '@turystack/proof-mode-gates/business-scope'

import {
	businessScope,
	coverage,
	FLOOR,
	packagePathOf,
	workspaceRootOf,
} from '../vitest.base.js'

/** A workspace root with the given package folders, as `create` lays it out. */
function workspace(...packages) {
	const root = realpathSync(mkdtempSync(join(tmpdir(), 'config-scope-')))

	writeFileSync(
		join(root, 'pnpm-workspace.yaml'),
		'packages:\n  - apps/*\n  - domains/*\n  - packages/*\n',
	)

	for (const path of packages) {
		mkdirSync(join(root, path, 'src'), {
			recursive: true,
		})
	}

	return root
}

/** Whether coverage counts a package-relative file, by the gate's own matcher. */
function counted(block, file) {
	const included = block.include.some((glob) => matchesGlob(file, glob))

	return included && !block.exclude.some((glob) => matchesGlob(file, glob))
}

describe('coverage', () => {
	it("takes include and exclude from the gate's list, package by package", () => {
		const root = workspace('domains/iam', 'apps/api', 'apps/console')

		for (const path of ['domains/iam', 'apps/api', 'apps/console']) {
			const block = coverage({
				cwd: join(root, path),
			})
			const scope = coverageScopeOf(path)

			assert.deepEqual(block.include, scope.include)
			assert.deepEqual(block.exclude, scope.exclude)
		}

		// Not a hand-written copy that happens to match today.
		assert.ok(BUSINESS_SCOPE.some((entry) => entry.packages === 'domains/*'))
	})

	it('measures a use-case and leaves out a route, a controller and the wiring', () => {
		const root = workspace('domains/iam', 'apps/api', 'apps/console')
		const iam = coverage({
			cwd: join(root, 'domains/iam'),
		})
		const api = coverage({
			cwd: join(root, 'apps/api'),
		})
		const console = coverage({
			cwd: join(root, 'apps/console'),
		})

		assert.equal(
			counted(iam, 'src/use-cases/user/create-user/create-user.use-case.ts'),
			true,
		)
		assert.equal(counted(iam, 'src/iam.module.ts'), false)
		assert.equal(counted(iam, 'src/user/user.schema.ts'), false)
		assert.equal(
			counted(api, 'src/controllers/console/user.controller.ts'),
			false,
		)
		assert.equal(counted(api, 'src/main.ts'), false)
		assert.equal(
			counted(console, 'src/features/users/user-list.tsx'),
			true,
		)
		assert.equal(counted(console, 'src/routes/users/index.tsx'), false)
		assert.equal(counted(console, 'src/router.tsx'), false)
	})

	it('holds the floor per file, and keeps the other overrides', () => {
		const root = workspace('domains/iam')
		const block = coverage({
			cwd: join(root, 'domains/iam'),
			reportsDirectory: 'coverage-integration',
		})

		assert.equal(FLOOR, 85)
		assert.deepEqual(block.thresholds, {
			branches: 85,
			functions: 85,
			lines: 85,
			perFile: true,
			statements: 85,
		})
		assert.equal(block.reportsDirectory, 'coverage-integration')
		assert.equal(block.provider, 'custom')
	})

	it('refuses a list of its own: that is the second list', () => {
		assert.throws(
			() =>
				coverage({
					exclude: ['src/routes/**'],
				}),
			/business scope of @turystack\/proof-mode-gates/u,
		)
		assert.throws(
			() =>
				coverage({
					include: ['src/**/*.ts'],
				}),
			/change it there, not here/u,
		)
	})
})

describe('packagePathOf', () => {
	it('is the folder relative to the one holding pnpm-workspace.yaml', () => {
		const root = workspace('domains/iam')

		assert.equal(workspaceRootOf(join(root, 'domains/iam/src')), root)
		assert.equal(packagePathOf(join(root, 'domains/iam')), 'domains/iam')
		assert.deepEqual(
			businessScope(join(root, 'domains/iam')),
			coverageScopeOf('domains/iam'),
		)
	})

	it('leaves out a file the gate exempts as declaration-only (TST-19), by path', () => {
		const root = workspace('apps/api')

		mkdirSync(join(root, 'apps/api/src/storage'), {
			recursive: true,
		})
		writeFileSync(
			join(root, 'apps/api/src/storage/storage.contexts.ts'),
			"export const storageContexts = defineStorageContexts({ logo: { accept: 'image' } })\n",
		)

		const scope = businessScope(join(root, 'apps/api'))

		assert.deepEqual(scope.include, coverageScopeOf('apps/api').include)
		assert.ok(scope.exclude.includes('src/storage/storage.contexts.ts'))
	})

	it('reads a library outside any workspace as the package it is', () => {
		const lonely = realpathSync(mkdtempSync(join(tmpdir(), 'config-lib-')))
		const library = join(lonely, 'nestjs-thing')

		mkdirSync(library)

		assert.equal(workspaceRootOf(library), undefined)
		assert.equal(packagePathOf(library), 'packages/nestjs-thing')
	})
})
