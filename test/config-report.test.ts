import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { loadConfig } from '../src/config'
import { ConfigError, lintText } from '../src/lint'
import { formatGithub, formatJson, formatPretty } from '../src/report'
import type { LintResult } from '../src/types'

const configDir = fileURLToPath(new URL('./fixtures/config', import.meta.url))
const project = fileURLToPath(new URL('./fixtures/project', import.meta.url))

describe('loadConfig', () => {
  it('returns an empty config when no file exists', async () => {
    expect(await loadConfig(project)).toEqual({})
  })

  it('loads an explicit configuration file', async () => {
    const config = await loadConfig(project, `${configDir}/vibe-check.config.json`)

    expect(config.rules).toEqual({ 'debug-leftover': 'off' })
    expect(config.failOn).toBe('warn')
  })

  it('throws on a missing explicit file', async () => {
    await expect(loadConfig(project, 'nope.json')).rejects.toThrow(ConfigError)
  })
})

const result: LintResult = {
  files: [
    {
      file: 'src/app.ts',
      score: 86,
      diagnostics: [
        {
          ruleId: 'debug-leftover',
          severity: 'warn',
          message: 'Leftover `console.log` call.',
          help: 'Remove it.',
          file: 'src/app.ts',
          line: 3,
          column: 1,
          endLine: 3,
          endColumn: 20
        },
        {
          ruleId: 'hardcoded-secret',
          severity: 'error',
          message: 'Looks like a GitHub token is hardcoded.',
          file: 'src/app.ts',
          line: 9,
          column: 7,
          endLine: 9,
          endColumn: 50
        }
      ]
    }
  ],
  diagnostics: [],
  counts: { error: 1, warn: 1, info: 0 },
  score: 86
}

result.diagnostics = result.files[0]!.diagnostics

describe('formatPretty', () => {
  it('renders findings, summary and score', () => {
    const output = formatPretty(result, { color: false })

    expect(output).toContain('src/app.ts')
    expect(output).toContain('3:1')
    expect(output).toContain('debug-leftover')
    expect(output).toContain('→ Remove it.')
    expect(output).toContain('1 error')
    expect(output).toContain('86/100')
  })

  it('renders a success message when nothing is found', () => {
    const output = formatPretty({ ...result, files: [{ file: 'a.ts', diagnostics: [], score: 100 }], counts: { error: 0, warn: 0, info: 0 }, diagnostics: [], score: 100 }, { color: false })

    expect(output).toContain('No issues found')
  })

  it('never emits escape codes when colors are disabled', () => {
    expect(formatPretty(result, { color: false })).not.toContain('\u001B[')
  })
})

describe('formatJson', () => {
  it('is valid JSON', () => {
    const parsed = JSON.parse(formatJson(result))

    expect(parsed.score).toBe(86)
    expect(parsed.files[0].diagnostics).toHaveLength(2)
  })
})

describe('formatGithub', () => {
  it('emits workflow commands', () => {
    const output = formatGithub(result).split('\n')

    expect(output[0]).toBe('::warning file=src/app.ts,line=3,col=1,endLine=3,endColumn=20,title=debug-leftover (vibe-check)::Leftover `console.log` call. Remove it.')
    expect(output[1]).toContain('::error file=src/app.ts,line=9')
  })
})

describe('lintText integration', () => {
  it('scores a sloppy file low', () => {
    const file = lintText(`import x from 'ghost-package'\nconsole.log(1)\n// TODO: fix`, { cwd: project, filename: 'src/slop.ts' })

    expect(file.score).toBeLessThan(90)
  })
})
