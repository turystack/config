/**
 * The provider of `coverage()` measures what the author wrote, and nothing of
 * what the compiler writes for a decorated class. Each case is a real Vitest
 * run over a small package.
 */

import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import {
	mkdirSync,
	mkdtempSync,
	readFileSync,
	realpathSync,
	rmSync,
	symlinkSync,
	writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { after, describe, it } from 'node:test'

import { blankValues } from '../vitest.coverage.js'

const packageRoot = resolve(import.meta.dirname, '..')
const roots = []

after(() => {
	for (const root of roots) {
		rmSync(root, {
			force: true,
			recursive: true,
		})
	}
})

/** Runs the case's test with coverage and gives the class's numbers. */
function measure(method, test) {
	const root = realpathSync(mkdtempSync(join(tmpdir(), 'config-coverage-')))
	const folder = join(root, 'domains/iam')
	const source = join(folder, 'src/use-cases')

	roots.push(root)
	mkdirSync(source, {
		recursive: true,
	})
	symlinkSync(join(packageRoot, 'node_modules'), join(folder, 'node_modules'))
	writeFileSync(join(root, 'pnpm-workspace.yaml'), 'packages:\n  - domains/*\n')
	writeFileSync(join(folder, 'package.json'), '{"name":"iam","type":"module"}')
	writeFileSync(
		join(folder, 'tsconfig.json'),
		'{"compilerOptions":{"emitDecoratorMetadata":true,"experimentalDecorators":true}}',
	)
	writeFileSync(join(source, 'repository.ts'), 'export class Repository {}\n')
	writeFileSync(
		join(source, 'get-user.use-case.ts'),
		[
			"import { Repository } from './repository.js'",
			'',
			'const Injectable = () => (_target: unknown) => {}',
			'',
			'@Injectable()',
			'export class GetUserUseCase {',
			'  constructor(readonly repository: Repository) {}',
			'',
			`  ${method}`,
			'}',
			'',
		].join('\n'),
	)
	writeFileSync(
		join(source, 'get-user.use-case.test.ts'),
		[
			"import { expect, it } from 'vitest'",
			"import { GetUserUseCase } from './get-user.use-case.js'",
			"import { Repository } from './repository.js'",
			'',
			`it('runs', () => { ${test} })`,
			'',
		].join('\n'),
	)
	writeFileSync(
		join(folder, 'vitest.config.mjs'),
		[
			`import { coverage } from ${JSON.stringify(join(packageRoot, 'vitest.base.js'))}`,
			'export default { test: { coverage: coverage() } }',
			'',
		].join('\n'),
	)

	const { status, stderr, stdout } = spawnSync(
		process.execPath,
		[
			join(packageRoot, 'node_modules/vitest/vitest.mjs'),
			'run',
			'--coverage',
		],
		{
			cwd: folder,
			encoding: 'utf8',
			env: {
				...process.env,
				NODE_TEST_CONTEXT: undefined,
			},
		},
	)
	const report = JSON.parse(
		readFileSync(join(folder, 'coverage/coverage-summary.json'), 'utf8'),
	)

	return {
		file: report[join(source, 'get-user.use-case.ts')],
		output: `${stdout}${stderr}`,
		status,
	}
}

describe('the coverage provider', () => {
	it('counts no branch for the metadata of an injected class', () => {
		const { file, output, status } = measure(
			'execute() { return this.repository }',
			'expect(new GetUserUseCase(new Repository()).execute()).toBeDefined()',
		)

		assert.equal(file.branches.total, 0, output)
		assert.equal(file.statements.pct, 100)
		assert.equal(status, 0, output)
	})

	it('still fails on a branch the author wrote and no test takes', () => {
		const { file, output, status } = measure(
			"execute(admin: boolean) { return admin ? 'admin' : 'user' }",
			"expect(new GetUserUseCase(new Repository()).execute(true)).toBe('admin')",
		)

		assert.equal(file.branches.total, 2, output)
		assert.equal(file.branches.covered, 1)
		assert.notEqual(status, 0)
		assert.match(output, /Coverage for branches \(50%\)/)
	})
})

describe('blankValues', () => {
	it('moves no offset and no line', () => {
		const code = 'a([\nX\n], b)'
		const blanked = blankValues(code, [
			{
				end: 7,
				start: 2,
			},
		])

		assert.equal(blanked, 'a(0\n \n , b)')
		assert.equal(blanked.length, code.length)
	})
})
