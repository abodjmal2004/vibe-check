import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import pc from 'picocolors'
import { initConfig, loadConfig } from './config'
import { ConfigError, lint, normalizeConfig } from './lint'
import { format } from './report'
import type { Format } from './report'
import { rules } from './rules'
import type { LintOptions } from './types'

export interface CliIO {
  stdout: (text: string) => void
  stderr: (text: string) => void
  cwd: string
  color: boolean
}

interface ParsedArgs {
  patterns: string[]
  format?: Format
  failOn?: 'error' | 'warn' | 'never'
  minScore?: number
  config?: string
  ignore: string[]
  maxFiles?: number
  color?: boolean
  help: boolean
  init: boolean
  version: boolean
  listRules: boolean
}

const FORMATS = new Set<Format>(['pretty', 'json', 'github'])
const FAIL_ON = new Set(['error', 'warn', 'never'])

export class UsageError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'UsageError'
  }
}

function valueOf(argv: string[], index: number, flag: string): string {
  const value = argv[index]

  if (value === undefined || value.startsWith('--')) {
    throw new UsageError(`Missing value for ${flag}.`)
  }

  return value
}

export function parseArgs(argv: string[]): ParsedArgs {
  const parsed: ParsedArgs = {
    patterns: [],
    ignore: [],
    help: false,
    init: false,
    version: false,
    listRules: false
  }

  for (let index = 0; index < argv.length; index++) {
    const argument = argv[index]!
    const [flag, inlineValue] = argument.startsWith('--') && argument.includes('=') ? [argument.slice(0, argument.indexOf('=')), argument.slice(argument.indexOf('=') + 1)] : [argument, undefined]

    const take = (): string => inlineValue ?? valueOf(argv, ++index, flag)

    switch (flag) {
      case '-h':
      case '--help':
        parsed.help = true
        break
      case '-v':
      case '--version':
        parsed.version = true
        break
      case '--list-rules':
        parsed.listRules = true
        break
      case '--init':
        if (inlineValue !== undefined) throw new UsageError('--init does not take a value.')
        parsed.init = true
        break
      case '--format': {
        const value = take()
        if (!FORMATS.has(value as Format)) {
          throw new UsageError(`Invalid --format "${value}". Use one of: pretty, json, github.`)
        }
        parsed.format = value as Format
        break
      }
      case '--fail-on': {
        const value = take()
        if (!FAIL_ON.has(value)) {
          throw new UsageError(`Invalid --fail-on "${value}". Use one of: error, warn, never.`)
        }
        parsed.failOn = value as ParsedArgs['failOn']
        break
      }
      case '--min-score': {
        const value = Number(take())
        if (!Number.isFinite(value) || value < 0 || value > 100) {
          throw new UsageError('--min-score must be a number between 0 and 100.')
        }
        parsed.minScore = value
        break
      }
      case '--max-files': {
        const value = Number(take())
        if (!Number.isInteger(value) || value < 0) {
          throw new UsageError('--max-files must be a positive integer.')
        }
        parsed.maxFiles = value
        break
      }
      case '--config':
        parsed.config = take()
        break
      case '--ignore':
        parsed.ignore.push(...take().split(',').map(pattern => pattern.trim()).filter(Boolean))
        break
      case '--no-color':
        parsed.color = false
        break
      case '--color':
        parsed.color = true
        break
      default:
        if (flag.startsWith('-')) {
          throw new UsageError(`Unknown option "${flag}". Run \`vibe-check --help\` for the available options.`)
        }
        parsed.patterns.push(argument)
    }
  }

  return parsed
}

export function version(): string {
  try {
    const require = createRequire(import.meta.url)
    return require('../package.json').version as string
  } catch {
    return '0.0.0'
  }
}

export function help(): string {
  return `vibe-check ${version()} — catch AI-generated slop before it ships.

Usage:
  vibe-check [patterns...] [options]

Patterns:
  Glob patterns to lint. Defaults to "**/*.{js,jsx,mjs,cjs,ts,tsx,mts,cts}".
  node_modules, dist, build and test caches are always ignored.

Options:
  --format <pretty|json|github>  Output format. "github" emits workflow annotations. (default: pretty)
  --fail-on <error|warn|never>   Severity that makes the command exit with code 1. (default: error)
  --min-score <0-100>            Also fail when the vibe score is below this value.
  --config <path>                Configuration file. (default: vibe-check.config.json)
  --init                         Create a starter config beside the nearest package.json or in the current directory.
  --ignore <patterns>            Extra glob patterns to ignore, comma separated. Can be repeated.
  --max-files <number>           Stop after linting this many files. (default: no limit)
  --no-color                     Disable colors.
  --list-rules                   Print every rule with its default severity.
  --help, -h                     Show this help.
  --version, -v                  Print the version.

Examples:
  vibe-check                       # lint the current project
  vibe-check src "packages/*/src"  # lint specific folders
  vibe-check --format github       # annotate a GitHub Actions run
  vibe-check --fail-on warn --min-score 80
`
}

export function listRules(): string {
  const width = Math.max(...rules.map(rule => rule.id.length))
  const lines = rules.map(rule => `  ${pc.bold(rule.id.padEnd(width))}  ${pc.dim(rule.severity.padEnd(5))}  ${rule.description}`)

  return [`Rules:`, ...lines].join('\n')
}

/** Run the CLI and return the exit code. Never calls `process.exit`. */
export async function run(argv: string[], io: Partial<CliIO> = {}): Promise<number> {
  const stdout = io.stdout ?? ((text: string) => process.stdout.write(text))
  const stderr = io.stderr ?? ((text: string) => process.stderr.write(text))
  const cwd = io.cwd ?? process.cwd()

  let args: ParsedArgs
  try {
    args = parseArgs(argv)
  } catch (error) {
    stderr(`${pc.red('vibe-check:')} ${(error as Error).message}\n`)
    return 2
  }

  if (args.help) {
    stdout(help())
    return 0
  }

  if (args.version) {
    stdout(version())
    return 0
  }

  if (args.listRules) {
    stdout(listRules())
    return 0
  }

  const color = args.color ?? (io.color ?? pc.isColorSupported)

  try {
    if (args.init) {
      const file = await initConfig(cwd)
      stdout(`Created ${file}\n`)
      return 0
    }

    const fileConfig = await loadConfig(cwd, args.config)

    const options: LintOptions = {
      cwd,
      include: fileConfig.include,
      ignore: [...(fileConfig.ignore ?? []), ...args.ignore],
      rules: fileConfig.rules,
      failOn: args.failOn ?? fileConfig.failOn,
      minScore: args.minScore ?? fileConfig.minScore,
      maxFiles: args.maxFiles
    }

    normalizeConfig(options)

    const result = await lint(args.patterns, options)
    const formatName = args.format ?? 'pretty'
    const output = format(result, formatName, { color: formatName === 'pretty' ? color : false })

    if (output.trim().length > 0) {
      stdout(formatName === 'pretty' ? `${output}\n` : output)
    }

    const failOn = options.failOn ?? 'error'
    const failed = (failOn === 'error' && result.counts.error > 0)
      || (failOn === 'warn' && result.counts.error + result.counts.warn > 0)
      || (options.minScore !== undefined && result.score < options.minScore)

    return failed ? 1 : 0
  } catch (error) {
    if (error instanceof ConfigError || error instanceof UsageError) {
      stderr(`${pc.red('vibe-check:')} ${error.message}\n`)
      return 2
    }

    stderr(`${pc.red('vibe-check:')} unexpected error: ${(error as Error)?.stack ?? String(error)}\n`)
    return 2
  }
}

export function readPackageVersion(): string {
  try {
    return JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')).version
  } catch {
    return version()
  }
}
