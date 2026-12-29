import { createRequire } from 'node:module'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'

/**
 * Vitest's own v8 coverage, less the code the compiler writes for a decorated
 * class.
 *
 * With `emitDecoratorMetadata`, each injected class becomes
 * `typeof X === "undefined" ? Object : X` in the class's metadata. Nobody
 * wrote that condition and no test can take its first side, yet it is mapped
 * back to the class: a use case with one injection and every line tested read
 * 50% of branches. What the author wrote is measured as before.
 */

/** The names TypeScript gives the metadata: `design:type`, `design:paramtypes`, `design:returntype`. */
const METADATA_PREFIX = 'design:'

/** Vitest and its v8 provider are the project's, not this package's. */
function fromProject(name) {
	const project = createRequire(join(process.cwd(), 'package.json'))

	return import(pathToFileURL(project.resolve(name)).href)
}

/** The value of every metadata call in the tree: the second argument of `(…)("design:…", value)`. */
export function metadataValues(ast) {
	const values = []
	const pending = [ast]

	while (pending.length > 0) {
		const node = pending.pop()

		if (Array.isArray(node)) {
			pending.push(...node)
			continue
		}

		if (node === null || typeof node !== 'object') {
			continue
		}

		const [name, value] =
			node.type === 'CallExpression' ? node.arguments : []

		if (
			value &&
			name.type === 'Literal' &&
			typeof name.value === 'string' &&
			name.value.startsWith(METADATA_PREFIX)
		) {
			values.push(value)
			continue
		}

		pending.push(...Object.values(node))
	}

	return values
}

/** The same code, each value turned into `0` and blanks: no offset and no line moves. */
export function blankValues(code, values) {
	let blanked = code

	for (const { end, start } of values) {
		const blank = blanked.slice(start + 1, end).replace(/[^\n]/g, ' ')

		blanked = `${blanked.slice(0, start)}0${blank}${blanked.slice(end)}`
	}

	return blanked
}

const { default: v8 } = await fromProject('@vitest/coverage-v8')

export default {
	...v8,
	async getProvider() {
		const provider = await v8.getProvider()
		const { parseAstAsync } = await fromProject('vitest/node')
		const remapCoverage = provider.remapCoverage.bind(provider)

		provider.remapCoverage = async (url, wrapperLength, source, functions) => {
			if (!source.code.includes(METADATA_PREFIX)) {
				return remapCoverage(url, wrapperLength, source, functions)
			}

			// A file that does not parse is the provider's to report.
			const ast = await parseAstAsync(source.code).catch(() => undefined)
			const code = blankValues(source.code, metadataValues(ast))

			return remapCoverage(url, wrapperLength, { ...source, code }, functions)
		}

		return provider
	},
}
