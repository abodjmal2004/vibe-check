/**
 * Public types shared by the CLI, the programmatic API and the rules.
 */

/** Severity of a single diagnostic. `off` is only valid in a config file. */
export type Severity = 'off' | 'info' | 'warn' | 'error'

/** A single finding reported by a rule. */
export interface Diagnostic {
  /** Rule identifier, e.g. `phantom-import`. */
  ruleId: string
  /** Severity reported for this finding. */
  severity: Exclude<Severity, 'off'>
  /** One line explanation of what was found. */
  message: string
  /** Optional suggestion on how to fix it. */
  help?: string
  /** Path of the file, relative to the current working directory when possible. */
  file: string
  /** 1-based line number. */
  line: number
  /** 1-based column number. */
  column: number
  /** 1-based end line number. */
  endLine: number
  /** 1-based end column number. */
  endColumn: number
}

/** Result of linting a single file. */
export interface FileResult {
  file: string
  diagnostics: Diagnostic[]
  score: number
}

/** Aggregated result of a lint run. */
export interface LintResult {
  files: FileResult[]
  diagnostics: Diagnostic[]
  counts: Record<Exclude<Severity, 'off'>, number>
  score: number
}

/** Rule level in a configuration file. */
export type RuleSetting = Severity | [Severity, Record<string, unknown>]

/** Configuration accepted by `vibe-check.config.json` or the programmatic API. */
export interface VibeCheckConfig {
  /** Glob patterns to lint. */
  include?: string[]
  /** Glob patterns to ignore. */
  ignore?: string[]
  /** Rule levels, or `[level, options]`. */
  rules?: Record<string, RuleSetting>
  /** Severity that makes the process exit with code 1. */
  failOn?: 'error' | 'warn' | 'never'
  /** Minimum score (0-100) required to exit with code 0. */
  minScore?: number
}

/** Options accepted by {@link lint} and the CLI. */
export interface LintOptions extends VibeCheckConfig {
  /** Working directory used to resolve globs and report paths. */
  cwd?: string
  /** Maximum number of files to lint. */
  maxFiles?: number
}
