import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { lintText } from '../src/lint'
import type { Diagnostic, VibeCheckConfig } from '../src/types'

const cwd = fileURLToPath(new URL('./fixtures/project', import.meta.url))

function lint(code: string, options: { filename?: string, config?: VibeCheckConfig } = {}): Diagnostic[] {
  return lintText(code, { cwd, filename: options.filename ?? 'src/file.ts', config: options.config }).diagnostics
}

function ids(diagnostics: Diagnostic[]): string[] {
  return diagnostics.map(diagnostic => diagnostic.ruleId)
}

describe('phantom-import', () => {
  it('reports packages that are neither installed nor declared', () => {
    const diagnostics = lint(`import { fake } from 'totally-made-up-package'`)

    expect(ids(diagnostics)).toContain('phantom-import')
    expect(diagnostics[0]!.message).toContain('totally-made-up-package')
  })

  it('accepts installed packages', () => {
    expect(ids(lint(`import pc from 'picocolors'`))).not.toContain('phantom-import')
  })

  it('accepts declared but not installed packages', () => {
    expect(ids(lint(`import { z } from 'zod'`))).not.toContain('phantom-import')
  })

  it('accepts node builtins and relative imports', () => {
    const diagnostics = lint(`import { readFile } from 'node:fs'\nimport './local'`)

    expect(ids(diagnostics)).not.toContain('phantom-import')
  })

  it('checks require() and dynamic import()', () => {
    const diagnostics = lint(`const a = require('nope-package')\nconst b = await import('other-nope')`)

    expect(diagnostics.filter(diagnostic => diagnostic.ruleId === 'phantom-import')).toHaveLength(2)
  })
})

describe('missing-relative-import', () => {
  it('reports relative imports pointing to missing files', () => {
    expect(ids(lint(`import './does-not-exist'`))).toContain('missing-relative-import')
  })

  it('accepts existing files with and without extension', () => {
    expect(ids(lint(`import './helpers'\nimport './helpers.ts'`))).not.toContain('missing-relative-import')
  })
})

describe('placeholder-code', () => {
  it('reports not implemented throws', () => {
    expect(ids(lint(`export function save() { throw new Error('Not implemented') }`))).toContain('placeholder-code')
  })

  it('reports placeholder values', () => {
    expect(ids(lint(`export const body = 'lorem ipsum dolor sit'`))).toContain('placeholder-code')
  })

  it('accepts real errors and values', () => {
    expect(ids(lint(`export function save() { throw new Error('Cannot save without a user') }\nexport const body = 'hello'`))).not.toContain('placeholder-code')
  })
})

describe('empty-catch', () => {
  it('reports empty catch blocks', () => {
    expect(ids(lint(`try { save() } catch (error) {}`))).toContain('empty-catch')
  })

  it('accepts handled errors', () => {
    expect(ids(lint(`try { save() } catch (error) { throw error }`))).not.toContain('empty-catch')
  })
})

describe('debug-leftover', () => {
  it('reports console.log and debugger', () => {
    const diagnostics = lint(`console.log('debug')\ndebugger`)

    expect(diagnostics.filter(diagnostic => diagnostic.ruleId === 'debug-leftover')).toHaveLength(2)
  })

  it('can be configured to allow console calls', () => {
    expect(ids(lint(`console.log('debug')`, { config: { rules: { 'debug-leftover': ['warn', { allowConsole: true }] } } }))).not.toContain('debug-leftover')
  })
})

describe('dead-branch', () => {
  it('reports if (false)', () => {
    expect(ids(lint(`if (false) { save() }`))).toContain('dead-branch')
  })

  it('accepts real conditions', () => {
    expect(ids(lint(`if (ready) { save() }`))).not.toContain('dead-branch')
  })
})

describe('assignment-in-condition', () => {
  it('reports assignments in conditions', () => {
    expect(ids(lint(`let a\nif (a = 1) { save() }`))).toContain('assignment-in-condition')
  })

  it('accepts comparisons', () => {
    expect(ids(lint(`const a = 1\nif (a === 1) { save() }`))).not.toContain('assignment-in-condition')
  })
})

describe('ts-suppression', () => {
  it('reports @ts-ignore and @ts-nocheck', () => {
    expect(ids(lint(`// @ts-ignore\nconst a = 1`))).toContain('ts-suppression')
    expect(ids(lint(`// @ts-nocheck\nconst a = 1`))).toContain('ts-suppression')
  })

  it('reports @ts-expect-error without a description', () => {
    expect(ids(lint(`// @ts-expect-error\nconst a = 1`))).toContain('ts-suppression')
  })

  it('accepts documented @ts-expect-error', () => {
    expect(ids(lint(`// @ts-expect-error: upstream types are wrong\nconst a = 1`))).not.toContain('ts-suppression')
  })
})

describe('test-without-assertions', () => {
  it('reports tests without assertions', () => {
    const diagnostics = lint(`it('works', () => { save() })`, { filename: 'src/file.test.ts' })

    expect(ids(diagnostics)).toContain('test-without-assertions')
  })

  it('reports tautological assertions', () => {
    const diagnostics = lint(`it('works', () => { expect(true).toBe(true) })`, { filename: 'src/file.test.ts' })

    expect(diagnostics.some(diagnostic => diagnostic.message.includes('Tautological'))).toBe(true)
  })

  it('accepts real assertions', () => {
    const diagnostics = lint(`it('works', () => { expect(save()).toBe(1) })`, { filename: 'src/file.test.ts' })

    expect(ids(diagnostics)).not.toContain('test-without-assertions')
  })

  it('ignores files that are not tests', () => {
    expect(ids(lint(`it('works', () => { save() })`))).not.toContain('test-without-assertions')
  })
})

describe('skipped-test', () => {
  it('reports .only and .skip', () => {
    const diagnostics = lint(`it.only('a', () => { expect(1).toBe(1) })\nit.skip('b', () => {})`, { filename: 'src/file.test.ts' })

    expect(diagnostics.filter(diagnostic => diagnostic.ruleId === 'skipped-test')).toHaveLength(2)
  })
})

describe('hardcoded-secret', () => {
  it('reports well known token formats', () => {
    // vibe-check-disable-next-line hardcoded-secret
    expect(ids(lint(`const key = 'ghp_abcdefghijklmnopqrstuvwxyz0123456789'`))).toContain('hardcoded-secret')
  })

  it('reports suspicious assignments', () => {
    expect(ids(lint(`const clientSecret = 'a8f5f167f44f4964e6c998dee827110c'`))).toContain('hardcoded-secret')
  })

  it('accepts placeholders and environment variables', () => {
    const diagnostics = lint(`const apiKey = process.env.API_KEY\nconst password = 'your-password-here'`)

    expect(ids(diagnostics)).not.toContain('hardcoded-secret')
  })

  it('does not report the same value twice', () => {
    // vibe-check-disable-next-line hardcoded-secret
    const diagnostics = lint(`const apiKey = 'sk-abcdefghijklmnopqrstuvwxyz'`)

    expect(diagnostics.filter(diagnostic => diagnostic.ruleId === 'hardcoded-secret')).toHaveLength(1)
  })
})

describe('todo-marker', () => {
  it('reports TODO comments', () => {
    const diagnostics = lint(`// TODO: implement the cache\nexport const a = 1`)

    expect(diagnostics).toContainEqual(expect.objectContaining({ ruleId: 'todo-marker', severity: 'info' }))
  })

  it('accepts regular comments', () => {
    expect(ids(lint(`// Returns the current user\nexport const a = 1`))).not.toContain('todo-marker')
  })
})

describe('rule configuration', () => {
  it('turns rules off', () => {
    expect(ids(lint(`console.log('x')`, { config: { rules: { 'debug-leftover': 'off' } } }))).not.toContain('debug-leftover')
  })

  it('overrides severities', () => {
    const diagnostics = lint(`console.log('x')`, { config: { rules: { 'debug-leftover': 'error' } } })

    expect(diagnostics[0]!.severity).toBe('error')
  })
})

describe('inline suppressions', () => {
  it('silences the next line for a single rule', () => {
    const diagnostics = lint(`// vibe-check-disable-next-line debug-leftover\nconsole.log('x')\nconsole.log('y')`)

    expect(diagnostics.filter(diagnostic => diagnostic.ruleId === 'debug-leftover')).toHaveLength(1)
  })

  it('silences several rules on the next line', () => {
    const diagnostics = lint(`// vibe-check-disable-next-line debug-leftover, todo-marker\nconsole.log('x') // TODO: remove`)

    expect(ids(diagnostics)).not.toContain('debug-leftover')
    expect(ids(diagnostics)).not.toContain('todo-marker')
  })

  it('silences every rule on the next line', () => {
    const diagnostics = lint(`// vibe-check-disable-next-line\ndebugger\nconsole.log('x')`)

    expect(diagnostics.filter(diagnostic => diagnostic.ruleId === 'debug-leftover')).toHaveLength(1)
    expect(diagnostics.find(diagnostic => diagnostic.ruleId === 'debug-leftover')!.line).toBe(3)
  })

  it('silences a rule for the rest of the file', () => {
    const diagnostics = lint(`// vibe-check-disable debug-leftover\nconsole.log('x')\nconsole.log('y')`)

    expect(ids(diagnostics)).not.toContain('debug-leftover')
  })

  it('ignores comments that are not directives', () => {
    const diagnostics = lint(`// vibe-check is great\nconsole.log('x')`)

    expect(ids(diagnostics)).toContain('debug-leftover')
  })
})
