import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { parseArgs, run } from '../src/cli'

const project = fileURLToPath(new URL('./fixtures/project', import.meta.url))
const clean = fileURLToPath(new URL('./fixtures/clean', import.meta.url))
const configDir = fileURLToPath(new URL('./fixtures/config', import.meta.url))

function createIO() {
  const out: string[] = []
  const err: string[] = []

  return {
    out,
    err,
    io: {
      stdout: (text: string) => out.push(text),
      stderr: (text: string) => err.push(text),
      color: false
    }
  }
}

describe('parseArgs', () => {
  it('collects patterns and options', () => {
    const args = parseArgs(['src', '--format', 'json', '--ignore', 'a,b', '--ignore=c', '--fail-on=warn'])

    expect(args.patterns).toEqual(['src'])
    expect(args.format).toBe('json')
    expect(args.ignore).toEqual(['a', 'b', 'c'])
    expect(args.failOn).toBe('warn')
  })

  it('rejects invalid values', () => {
    expect(() => parseArgs(['--format', 'xml'])).toThrow()
    expect(() => parseArgs(['--fail-on', 'always'])).toThrow()
    expect(() => parseArgs(['--min-score', '200'])).toThrow()
    expect(() => parseArgs(['--nope'])).toThrow()
    expect(() => parseArgs(['--format'])).toThrow()
  })
})

describe('run', () => {
  it('prints the help', async () => {
    const { io, out } = createIO()
    const code = await run(['--help'], io)

    expect(code).toBe(0)
    expect(out.join('')).toContain('Usage:')
  })

  it('prints the version', async () => {
    const { io, out } = createIO()
    const code = await run(['--version'], io)

    expect(code).toBe(0)
    expect(out.join('')).toMatch(/^\d+\.\d+\.\d+/)
  })

  it('lists the rules', async () => {
    const { io, out } = createIO()
    const code = await run(['--list-rules'], io)

    expect(code).toBe(0)
    expect(out.join('')).toContain('phantom-import')
    expect(out.join('')).toContain('hardcoded-secret')
  })

  it('exits with 2 on usage errors', async () => {
    const { io, err } = createIO()
    const code = await run(['--unknown'], io)

    expect(code).toBe(2)
    expect(err.join('')).toContain('Unknown option')
  })

  it('passes on a clean project', async () => {
    const { io, out } = createIO()
    const code = await run([], { ...io, cwd: clean })

    expect(code).toBe(0)
    expect(out.join('')).toContain('No issues found')
  })

  it('fails on errors by default', async () => {
    const { io, out } = createIO()
    const code = await run([], { ...io, cwd: project })

    expect(code).toBe(1)
    expect(out.join('')).toContain('vibe score')
  })

  it('does not fail with --fail-on never', async () => {
    const { io } = createIO()
    const code = await run(['--fail-on', 'never'], { ...io, cwd: project })

    expect(code).toBe(0)
  })

  it('fails when the score is below --min-score', async () => {
    const { io } = createIO()
    const code = await run(['--min-score', '99'], { ...io, cwd: project })

    expect(code).toBe(1)
  })

  it('outputs valid JSON', async () => {
    const { io, out } = createIO()
    await run(['--format', 'json'], { ...io, cwd: project })

    const parsed = JSON.parse(out.join(''))
    expect(parsed.score).toBeTypeOf('number')
    expect(Array.isArray(parsed.diagnostics)).toBe(true)
  })

  it('outputs GitHub annotations', async () => {
    const { io, out } = createIO()
    await run(['--format', 'github'], { ...io, cwd: project })

    expect(out.join('')).toMatch(/^::(error|warning) file=/m)
  })

  it('loads a configuration file', async () => {
    const { io, out } = createIO()
    const code = await run(['--config', `${configDir}/vibe-check.config.json`, '--min-score', '0'], { ...io, cwd: clean })

    expect(code).toBe(0)
    expect(out.join('')).not.toContain('debug-leftover')
  })

  it('exits with 2 on a broken configuration file', async () => {
    const { io, err } = createIO()
    const code = await run(['--config', 'does-not-exist.json'], { ...io, cwd: project })

    expect(code).toBe(2)
    expect(err.join('')).toContain('not found')
  })
})
