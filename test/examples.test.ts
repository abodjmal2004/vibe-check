import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { lint } from '../src/index'

const root = fileURLToPath(new URL('..', import.meta.url))
const sloppy = join(root, 'examples/sloppy')
const clean = join(root, 'examples/clean')

describe('examples', () => {
  it('reports every smell in the sloppy example', async () => {
    const result = await lint([sloppy], { cwd: root })
    const ids = new Set(result.diagnostics.map((d) => d.ruleId))

    for (const rule of [
      'phantom-import',
      'missing-relative-import',
      'hardcoded-secret',
      'placeholder-code',
      'empty-catch',
      'debug-leftover',
      'dead-branch',
      'ts-suppression',
      'test-without-assertions',
      'skipped-test',
      'todo-marker'
    ]) {
      expect(ids, `expected the sloppy example to trigger ${rule}`).toContain(rule)
    }

    expect(result.counts.error).toBeGreaterThanOrEqual(5)
    expect(result.score).toBeLessThan(20)
  })

  it('stays quiet on the clean example', async () => {
    const result = await lint([clean], { cwd: root })

    expect(result.diagnostics).toEqual([])
    expect(result.score).toBe(100)
    expect(result.counts).toEqual({ error: 0, warn: 0, info: 0 })
  })
})
