import { existsSync } from 'node:fs'
import { dirname, extname, isAbsolute, resolve as resolvePath } from 'node:path'
import { staticString, walk } from '../ast'
import { isDeclared, isIgnoredSpecifier, packageName } from '../resolve'
import type { Rule, RuleContext } from './types'

const RELATIVE_EXTENSIONS = ['', '.ts', '.tsx', '.js', '.jsx', '.mjs', '.cjs', '.d.ts', '.mts', '.cts', '.json', '.vue']
const INDEX_FILES = ['index.ts', 'index.tsx', 'index.js', 'index.jsx', 'index.mjs', 'index.cjs', 'index.vue']

function isRelative(specifier: string): boolean {
  return specifier.startsWith('./') || specifier.startsWith('../') || specifier === '.' || specifier === '..'
}

/** Collect every static import/export/`import()` specifier of a file. */
function collectSpecifiers(context: RuleContext): { specifier: string, start: number, end: number, kind: string }[] {
  const specifiers: { specifier: string, start: number, end: number, kind: string }[] = []

  walk(context.ast, (node) => {
    if (node.type === 'ImportDeclaration' || node.type === 'ExportNamedDeclaration' || node.type === 'ExportAllDeclaration') {
      const source = node.source
      const value = staticString(source)
      if (value !== undefined) {
        specifiers.push({ specifier: value, start: source.start, end: source.end, kind: 'import' })
      }
    }

    if (node.type === 'ImportExpression') {
      const value = staticString(node.source)
      if (value !== undefined) {
        specifiers.push({ specifier: value, start: node.source.start, end: node.source.end, kind: 'import()' })
      }
    }

    // `require()` is still common in generated CommonJS code.
    if (node.type === 'CallExpression' && node.callee?.type === 'Identifier' && node.callee.name === 'require') {
      const value = staticString(node.arguments?.[0])
      if (value !== undefined) {
        specifiers.push({ specifier: value, start: node.arguments[0].start, end: node.arguments[0].end, kind: 'require()' })
      }
    }
  })

  return specifiers
}

function relativeExists(file: string, specifier: string): boolean {
  const base = isAbsolute(specifier) ? specifier : resolvePath(dirname(file), specifier)

  if (RELATIVE_EXTENSIONS.some(extension => extension && existsSync(base + extension))) {
    return true
  }

  if (existsSync(base)) {
    return true
  }

  if (!extname(specifier) && INDEX_FILES.some(index => existsSync(resolvePath(base, index)))) {
    return true
  }

  return false
}

/**
 * Flag imports of packages that cannot be resolved and are not declared in any
 * `package.json` of the project: the classic "the model invented a package" bug.
 */
export const phantomImport: Rule = {
  id: 'phantom-import',
  description: 'Report imports of packages that are neither installed nor declared in package.json.',
  severity: 'error',
  create(context) {
    const declaredCache = new Map<string, boolean>()

    for (const { specifier, start, end } of collectSpecifiers(context)) {
      if (isRelative(specifier) || isAbsolute(specifier) || isIgnoredSpecifier(specifier)) {
        continue
      }

      if (context.resolve(specifier)) {
        continue
      }

      const name = packageName(specifier)
      if (!declaredCache.has(name)) {
        declaredCache.set(name, isDeclared(context.packageJsons, name))
      }

      // Declared but not installed (fresh clone, optional dependency...) is not a phantom import.
      if (declaredCache.get(name)) {
        continue
      }

      context.report(start, end, `"${specifier}" is not installed and not declared in package.json.`, 'Remove the import, or run `npm install ' + name + '` (or `npm install -D` if it is only needed at build time).')
    }
  }
}

/** Flag relative imports pointing to files that do not exist. */
export const missingRelativeImport: Rule = {
  id: 'missing-relative-import',
  description: 'Report relative imports that point to files which do not exist.',
  severity: 'error',
  create(context) {
    for (const { specifier, start, end } of collectSpecifiers(context)) {
      if (!isRelative(specifier)) {
        continue
      }

      if (relativeExists(context.file, specifier)) {
        continue
      }

      context.report(start, end, `"${specifier}" does not exist relative to this file.`, 'Create the missing file, or fix the import path.')
    }
  }
}
