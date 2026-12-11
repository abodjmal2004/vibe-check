import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { ConfigError, findFiles, lint, lintText, normalizeConfig, scoreOf } from '../src/lint'

const project = fileURLToPath(new URL('./fixtures/project', import.meta.url))
const clean = fileURLToPath(new URL('./fixtures/clean', import.meta.url))

describe('normalizeConfig', () => {
  it('applies defaults', () => {
    const config = normalizeConfig()

    expect(config.include!.length).toBeGreaterThan(0)
    expect(config.ignore).toContain('**/node_modules/**')
    expect(config.rules).toEqual({})
  })

  it('rejects unknown rules', () => {
    expect(() => normalizeConfig({ rules: { 'not-a-rule': 'error' } })).toThrow(ConfigError)
  })

  it('rejects invalid severities', () => {
    expect(() => normalizeConfig({ rules: { 'debug-leftover': 'loud' as any } })).toThrow(ConfigError)
  })

  it('rejects invalid failOn and minScore', () => {
    expect(() => normalizeConfig({ failOn: 'sometimes' as any })).toThrow(ConfigError)
    expect(() => normalizeConfig({ minScore: 120 })).toThrow(ConfigError)
  })
})

describe('lintText', () => {
  it('reports the display path relative to the cwd', () => {
    const result = lintText('console.log(1)', { cwd: project, filename: 'src/file.ts' })

    expect(result.file).toBe('src/file.ts')
    expect(result.diagnostics[0]!.file).toBe('src/file.ts')
  })

  it('reports syntax errors and stops', () => {
    const result = lintText('const =', { cwd: project, filename: 'src/broken.ts' })

    expect(result.diagnostics.some(diagnostic => diagnostic.ruleId === 'parse-error')).toBe(true)
    expect(result.score).toBe(0)
  })

  it('sorts diagnostics by position', () => {
    const result = lintText('console.log(1)\n// TODO: fix\nconsole.log(2)', { cwd: project, filename: 'src/file.ts' })

    expect(result.diagnostics.map(diagnostic => diagnostic.line)).toEqual([1, 2, 3])
  })
})

describe('scoreOf', () => {
  it('weights severities', () => {
    expect(scoreOf([])).toBe(100)
    expect(scoreOf([{ severity: 'error' }])).toBe(90)
    expect(scoreOf([{ severity: 'warn' }, { severity: 'info' }])).toBe(95)
    expect(scoreOf(Array.from({ length: 20 }, () => ({ severity: 'error' as const })))).toBe(0)
  })
})

describe('findFiles', () => {
  it('finds TypeScript files and ignores node_modules', async () => {
    const files = await findFiles(undefined, { cwd: project, ignore: ['**/node_modules/**'], maxFiles: 0 })

    expect(files.some(file => file.endsWith('helpers.ts'))).toBe(true)
    expect(files.some(file => file.includes('node_modules'))).toBe(false)
  })

  it('honours the maxFiles limit', async () => {
    const files = await findFiles(undefined, { cwd: project, ignore: [], maxFiles: 1 })

    expect(files).toHaveLength(1)
  })
})

describe('lint', () => {
  it('lints a clean project', async () => {
    const result = await lint(undefined, { cwd: clean })

    expect(result.files).toHaveLength(1)
    expect(result.diagnostics).toEqual([])
    expect(result.score).toBe(100)
  })

  it('aggregates diagnostics and counts', async () => {
    const result = await lint(undefined, { cwd: project })

    expect(result.counts.error + result.counts.warn + result.counts.info).toBe(result.diagnostics.length)
    expect(result.files.length).toBeGreaterThan(0)
  })
})
