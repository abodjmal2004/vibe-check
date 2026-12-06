import { existsSync, readFileSync } from 'node:fs'
import { createRequire, builtinModules } from 'node:module'
import { dirname, join, parse as parsePath } from 'node:path'

const BUILTINS = new Set([
  ...builtinModules,
  ...builtinModules.map(name => `node:${name}`)
])

const IGNORED_PREFIXES = ['node:', 'bun:', 'deno:', 'virtual:', 'data:', 'http:', 'https:', 'file:', '#']

/** Package name of a bare specifier (`@scope/name/sub` -> `@scope/name`). */
export function packageName(specifier: string): string {
  const parts = specifier.split('/')

  if (specifier.startsWith('@')) {
    return parts.slice(0, 2).join('/')
  }

  return parts[0]!
}

/** Whether a specifier points to a builtin, a URL or a package-manager alias. */
export function isIgnoredSpecifier(specifier: string): boolean {
  return BUILTINS.has(specifier) || IGNORED_PREFIXES.some(prefix => specifier.startsWith(prefix))
}

const DEPENDENCY_FIELDS = [
  'dependencies',
  'devDependencies',
  'peerDependencies',
  'optionalDependencies'
]

export interface PackageJson {
  dir: string
  data: Record<string, any>
}

/** Parse a JSON file, returning `null` instead of throwing on malformed input. */
function readJson(file: string): Record<string, any> | null {
  const text = readFileSync(file, 'utf8')

  try {
    const data = JSON.parse(text)
    return data && typeof data === 'object' ? data : null
  } catch {
    return null
  }
}

/** Read every `package.json` from `start` up to the filesystem root. */
export function readAncestorPackageJsons(start: string): PackageJson[] {
  const result: PackageJson[] = []
  let current = start
  const { root } = parsePath(current)

  while (true) {
    const file = join(current, 'package.json')

    if (existsSync(file)) {
      const data = readJson(file)

      if (data) {
        result.push({ dir: current, data })
      }
    }

    if (current === root) {
      break
    }

    current = dirname(current)
  }

  return result
}

/** Whether a package is declared in one of the given `package.json` files. */
export function isDeclared(packageJsons: PackageJson[], name: string): boolean {
  return packageJsons.some(({ data }) => DEPENDENCY_FIELDS.some((field) => {
    const dependencies = data[field]
    return Boolean(dependencies && typeof dependencies === 'object' && name in dependencies)
  }))
}

/**
 * Create a resolver bound to a file. It returns `true` when Node can resolve
 * the specifier from that file, following the regular `node_modules` lookup.
 */
export function createResolver(file: string): (specifier: string) => boolean {
  const require = createRequire(file)

  return (specifier: string) => {
    try {
      require.resolve(specifier)
      return true
    } catch {
      return false
    }
  }
}
