import type { AstComment, AstNode } from '../ast'
import type { PackageJson } from '../resolve'
import type { Diagnostic } from '../types'

/** Context handed to every rule when a file is linted. */
export interface RuleContext {
  /** Absolute path of the linted file. */
  file: string
  /** Path used in diagnostics (relative to the working directory when possible). */
  displayPath: string
  /** Source code of the file. */
  code: string
  /** Source code split by lines. */
  lines: string[]
  /** Parsed program. */
  ast: AstNode
  /** Comments of the file. */
  comments: AstComment[]
  /** Whether the file looks like a test file. */
  isTestFile: boolean
  /** Resolve a bare specifier with Node resolution from this file. */
  resolve: (specifier: string) => boolean
  /** Every `package.json` between this file and the filesystem root. */
  packageJsons: PackageJson[]
  /** Rule options coming from the configuration. */
  options: Record<string, any>
  /** Report a finding. Offsets are absolute positions in `code`. */
  report: (start: number, end: number, message: string, help?: string) => void
}

/** A lint rule. */
export interface Rule {
  /** Unique identifier, kebab-case. */
  id: string
  /** Short description shown in the docs and `--list-rules`. */
  description: string
  /** Severity used when the configuration does not override it. */
  severity: Exclude<Diagnostic['severity'], 'off'>
  /** Run the rule against a file. */
  create: (context: RuleContext) => void
}
