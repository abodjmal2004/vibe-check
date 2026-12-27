import { existsSync } from 'node:fs'
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it, onTestFinished, vi } from 'vitest'
import { parseArgs, run } from '../src/cli'
import { CONFIG_FILE, loadConfig } from '../src/config'

vi.mock('node:fs', async (importOriginal) => {
  const fs = await importOriginal<typeof import('node:fs')>()
  return { ...fs, existsSync: vi.fn(fs.existsSync) }
})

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
    expect(() => parseArgs(['--init=false'])).toThrow()
  })
})

describe('--init', () => {
  async function tempProject() {
    const dir = await mkdtemp(join(tmpdir(), 'vibe-check-'))
    onTestFinished(() => rm(dir, { recursive: true, force: true }))
    return dir
  }

  it('creates a usable starter config beside the nearest package.json', async () => {
    const root = await tempProject()
    const pkg = join(root, 'packages', 'app')
    const cwd = join(pkg, 'src')
    await mkdir(cwd, { recursive: true })
    await writeFile(join(root, 'package.json'), '{}')
    await writeFile(join(pkg, 'package.json'), '{}')
    const { io, out } = createIO()

    expect(await run(['--init'], { ...io, cwd })).toBe(0)
    expect(out.join('')).toContain(join(pkg, CONFIG_FILE))
    expect(await loadConfig(pkg)).toMatchObject({
      $comment: expect.stringContaining('rules'),
      ignore: [],
      rules: {},
      failOn: 'error'
    })
    expect(await run([], { ...io, cwd: pkg })).toBe(0)
  })

  it('uses the working directory when there is no package.json', async () => {
    const cwd = await tempProject()
    const { io, out } = createIO()

    // The host's temporary directory may itself be inside a package.
    await vi.mocked(existsSync).withImplementation(() => false, async () => {
      expect(await run(['--init'], { ...io, cwd })).toBe(0)
    })
    expect(out.join('')).toContain(join(cwd, CONFIG_FILE))
    expect(await loadConfig(cwd)).toHaveProperty('rules')
  })

  it('refuses to overwrite an existing config even if it is invalid', async () => {
    const cwd = await tempProject()
    const file = join(cwd, CONFIG_FILE)
    await writeFile(join(cwd, 'package.json'), '{}')
    await writeFile(file, 'work in progress')
    const { io, err, out } = createIO()

    expect(await run(['--init'], { ...io, cwd })).toBe(2)
    expect(err.join('')).toContain(file)
    expect(err.join('')).toContain('already exists')
    expect(out).toEqual([])
    expect(await readFile(file, 'utf8')).toBe('work in progress')
  })
})

describe('run', () => {
  it('prints the help', async () => {
    const { io, out } = createIO()
    const code = await run(['--help'], io)

    expect(code).toBe(0)
    expect(out.join('')).toContain('Usage:')
    expect(out.join('')).toContain('--init')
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
