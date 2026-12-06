import { readFile } from 'node:fs/promises'
import { statSync } from 'node:fs'
import { dirname, relative, resolve } from 'node:path'
import { glob } from 'tinyglobby'
import { parse, PositionMap } from './ast'
import type { AstComment } from './ast'
import { createResolver, readAncestorPackageJsons } from './resolve'
import { ruleMap, rules } from './rules'
import type { RuleContext } from './rules'
import type { Diagnostic, FileResult, LintOptions, LintResult, RuleSetting, Severity, VibeCheckConfig } from './types'

export const DEFAULT_INCLUDE = ['**/*.{js,jsx,mjs,cjs,ts,tsx,mts,cts}']

const SOURCE_EXTENSIONS = ['.js', '.jsx', '.mjs', '.cjs', '.ts', '.tsx', '.mts', '.cts']

/** True when the path looks like a file this linter can parse. */
export function isSourceFile(file: string): boolean {
  return SOURCE_EXTENSIONS.some((extension) => file.endsWith(extension))
}

/** Turn a plain directory into a glob that only walks source files. */
function expandPattern(pattern: string): string {
  const normalized = pattern.replace(/\\/g, '/')

  if (/[*?[\]{}()!]/.test(normalized)) {
    return normalized
  }

  const stats = statSync(resolve(pattern), { throwIfNoEntry: false })

  if (stats?.isDirectory()) {
    return `${normalized.replace(/\/+$/, '')}/${DEFAULT_INCLUDE[0]}`
  }

  return normalized
}

export const DEFAULT_IGNORE = [
  '**/node_modules/**',
  '**/.git/**',
  '**/dist/**',
  '**/build/**',
  '**/out/**',
  '**/coverage/**',
  '**/.nuxt/**',
  '**/.output/**',
  '**/.next/**',
  '**/.vercel/**',
  '**/*.min.js',
  '**/*.bundle.js',
  '**/*.d.ts',
  '**/vendor/**'
]

/** Weight of each severity in the score. */
export const SCORE_WEIGHTS: Record<Exclude<Severity, 'off'>, number> = {
  error: 10,
  warn: 4,
  info: 1
}

export class ConfigError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'ConfigError'
  }
}

const SEVERITIES = new Set<Severity>(['off', 'info', 'warn', 'error'])

/** Validate user configuration and normalize rule settings. */
export function normalizeConfig(config: VibeCheckConfig = {}): VibeCheckConfig & { rules: Record<string, [Severity, Record<string, any>]> } {
  const normalized: Record<string, [Severity, Record<string, any>]> = {}

  for (const [id, setting] of Object.entries(config.rules ?? {})) {
    if (!ruleMap.has(id)) {
      throw new ConfigError(`Unknown rule "${id}". Run \`vibe-check --list-rules\` to see the available rules.`)
    }

    const [severity, options] = Array.isArray(setting) ? setting : [setting, {}]

    if (!SEVERITIES.has(severity)) {
      throw new ConfigError(`Invalid severity "${severity}" for rule "${id}". Use one of: off, info, warn, error.`)
    }

    normalized[id] = [severity, options ?? {}]
  }

  if (config.failOn && !['error', 'warn', 'never'].includes(config.failOn)) {
    throw new ConfigError(`Invalid failOn value "${config.failOn}". Use one of: error, warn, never.`)
  }

  if (config.minScore !== undefined && (typeof config.minScore !== 'number' || config.minScore < 0 || config.minScore > 100)) {
    throw new ConfigError('minScore must be a number between 0 and 100.')
  }

  return {
    ...config,
    include: config.include?.length ? config.include : DEFAULT_INCLUDE,
    ignore: [...DEFAULT_IGNORE, ...(config.ignore ?? [])],
    rules: normalized
  }
}

const TEST_FILE = /(?:[.-](?:test|spec))\.[cm]?[jt]sx?$/
const TEST_DIRECTORY = /(?:^|[/\\])(?:__tests__|tests?|specs?)(?:[/\\]|$)/

function isTestFile(file: string): boolean {
  const normalized = file.replace(/\\/g, '/')
  return TEST_FILE.test(normalized) || TEST_DIRECTORY.test(normalized)
}

function severityOf(config: ReturnType<typeof normalizeConfig>, ruleId: string, fallback: Exclude<Severity, 'off'>): Severity {
  return config.rules[ruleId]?.[0] ?? fallback
}

/** Lint a single piece of code. Useful for editors and tests. */
export function lintText(code: string, options: { filename?: string, cwd?: string, config?: VibeCheckConfig } = {}): FileResult {
  const cwd = options.cwd ?? process.cwd()
  const filename = resolve(cwd, options.filename ?? 'file.ts')
  const config = normalizeConfig(options.config)

  return lintSource(code, filename, cwd, config)
}

function lintSource(code: string, filename: string, cwd: string, config: ReturnType<typeof normalizeConfig>): FileResult {
  const displayPath = relative(cwd, filename).split('\\').join('/')
  const positions = new PositionMap(code)
  const diagnostics: Diagnostic[] = []

  const parsed = parse(filename, code)

  if (parsed.errors.length > 0) {
    for (const message of parsed.errors.slice(0, 5)) {
      const position = positions.position(0)
      diagnostics.push({
        ruleId: 'parse-error',
        severity: 'error',
        message: `Failed to parse the file: ${message}`,
        help: 'Fix the syntax error, or add the file to `ignore` if it is not JavaScript/TypeScript.',
        file: displayPath,
        line: position.line,
        column: position.column,
        endLine: position.line,
        endColumn: position.column
      })
    }

    return { file: displayPath, diagnostics, score: 0 }
  }

  let currentRule: typeof rules[number] | undefined
  let severity: Severity = 'warn'

  const context: RuleContext = {
    file: filename,
    displayPath,
    code,
    lines: code.split('\n'),
    ast: parsed.program,
    comments: parsed.comments,
    isTestFile: isTestFile(displayPath),
    resolve: createResolver(filename),
    packageJsons: readAncestorPackageJsons(dirname(filename)),
    options: {},
    report(start, end, message, help) {
      const from = positions.position(start)
      const to = positions.position(end)

      diagnostics.push({
        ruleId: currentRule!.id,
        severity: severity as Exclude<Severity, 'off'>,
        message,
        help,
        file: displayPath,
        line: from.line,
        column: from.column,
        endLine: to.line,
        endColumn: to.column
      })
    }
  }

  for (const rule of rules) {
    const level = severityOf(config, rule.id, rule.severity)

    if (level === 'off') {
      continue
    }

    currentRule = rule
    severity = level
    context.options = config.rules[rule.id]?.[1] ?? {}

    try {
      rule.create(context)
    } catch (error) {
      diagnostics.push({
        ruleId: rule.id,
        severity: 'error',
        message: `The rule crashed: ${(error as Error)?.message ?? String(error)}`,
        help: 'Please report this at https://github.com/abodjmal2004/vibe-check/issues',
        file: displayPath,
        line: 1,
        column: 1,
        endLine: 1,
        endColumn: 1
      })
    }
  }

  diagnostics.sort((a, b) => a.line - b.line || a.column - b.column || a.ruleId.localeCompare(b.ruleId))

  const visible = applySuppressions(diagnostics, parsed.comments, positions)

  return { file: displayPath, diagnostics: visible, score: scoreOf(visible) }
}

const SUPPRESSION_DIRECTIVE = /vibe-check-disable(-next-line)?(?:\s+([A-Za-z0-9_-]+(?:[\s,]+[A-Za-z0-9_-]+)*))?/

function parseRuleList(value: string | undefined): string[] {
  if (!value) {
    return []
  }

  return value
    .split(/[\s,]+/)
    .map((id) => id.trim())
    .filter((id) => id.length > 0 && id !== 'and')
}

/**
 * Drop diagnostics silenced by inline comments:
 * `// vibe-check-disable-next-line rule-id` for a single line and
 * `// vibe-check-disable rule-id` for the rest of the file.
 */
function applySuppressions(diagnostics: Diagnostic[], comments: AstComment[], positions: PositionMap): Diagnostic[] {
  if (comments.length === 0) {
    return diagnostics
  }

  const fileLevel = new Set<string>()
  const nextLine = new Map<number, Set<string>>()

  for (const comment of comments) {
    const match = comment.value.match(SUPPRESSION_DIRECTIVE)

    if (!match) {
      continue
    }

    const ids = parseRuleList(match[2])
    const target = ids.length > 0 ? ids : ['all']

    if (match[1]) {
      const line = positions.position(comment.end).line + 1
      const set = nextLine.get(line) ?? new Set<string>()
      for (const id of target) {
        set.add(id)
      }
      nextLine.set(line, set)
    } else {
      for (const id of target) {
        fileLevel.add(id)
      }
    }
  }

  if (fileLevel.size === 0 && nextLine.size === 0) {
    return diagnostics
  }

  return diagnostics.filter((diagnostic) => {
    if (fileLevel.has('all') || fileLevel.has(diagnostic.ruleId)) {
      return false
    }

    const set = nextLine.get(diagnostic.line)
    return !(set && (set.has('all') || set.has(diagnostic.ruleId)))
  })
}

/** Score of a set of diagnostics, from 0 to 100. */
export function scoreOf(diagnostics: Pick<Diagnostic, 'severity'>[]): number {
  const penalty = diagnostics.reduce((total, diagnostic) => total + SCORE_WEIGHTS[diagnostic.severity], 0)
  return Math.max(0, 100 - penalty)
}

function countsOf(diagnostics: Diagnostic[]): Record<Exclude<Severity, 'off'>, number> {
  const counts = { error: 0, warn: 0, info: 0 }

  for (const diagnostic of diagnostics) {
    counts[diagnostic.severity]++
  }

  return counts
}

/** Resolve the list of files to lint for the given patterns. */
export async function findFiles(patterns: string[] | undefined, options: { cwd: string, ignore: string[], maxFiles: number }): Promise<string[]> {
  const requested = patterns?.length ? patterns.map(expandPattern) : DEFAULT_INCLUDE
  const files = await glob(requested, {
    cwd: options.cwd,
    ignore: options.ignore,
    absolute: true,
    dot: false,
    onlyFiles: true,
    followSymbolicLinks: false
  })

  const sorted = files.filter(isSourceFile).sort((a, b) => a.localeCompare(b))

  return options.maxFiles > 0 ? sorted.slice(0, options.maxFiles) : sorted
}

/** Lint files matching the given glob patterns. */
export async function lint(patterns?: string[], options: LintOptions = {}): Promise<LintResult> {
  const cwd = resolve(options.cwd ?? process.cwd())
  const config = normalizeConfig(options)
  const files = await findFiles(patterns, { cwd, ignore: config.ignore!, maxFiles: options.maxFiles ?? 0 })

  const results: FileResult[] = []

  for (const file of files) {
    let code: string

    try {
      code = await readFile(file, 'utf8')
    } catch {
      continue
    }

    results.push(lintSource(code, file, cwd, config))
  }

  const diagnostics = results.flatMap(result => result.diagnostics)

  return {
    files: results,
    diagnostics,
    counts: countsOf(diagnostics),
    score: scoreOf(diagnostics)
  }
}
