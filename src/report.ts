import pc from 'picocolors'
import type { Diagnostic, LintResult } from './types'

export type Format = 'pretty' | 'json' | 'github'

const LABELS = {
  error: 'error',
  warn: 'warning',
  info: 'info'
} as const

function colorize(severity: Diagnostic['severity'], text: string): string {
  if (severity === 'error') {
    return pc.red(text)
  }

  if (severity === 'warn') {
    return pc.yellow(text)
  }

  return pc.blue(text)
}

function vibeLabel(score: number): string {
  if (score >= 90) {
    return pc.green('clean')
  }

  if (score >= 70) {
    return pc.green('decent')
  }

  if (score >= 50) {
    return pc.yellow('questionable')
  }

  if (score >= 25) {
    return pc.red('suspicious')
  }

  return pc.red('slop')
}

function bar(score: number, width = 20): string {
  const filled = Math.round((score / 100) * width)
  const empty = width - filled
  const filledBar = '█'.repeat(filled)
  const emptyBar = '░'.repeat(empty)

  if (score >= 70) {
    return pc.green(filledBar) + pc.dim(emptyBar)
  }

  if (score >= 40) {
    return pc.yellow(filledBar) + pc.dim(emptyBar)
  }

  return pc.red(filledBar) + pc.dim(emptyBar)
}

function truncate(text: string, max: number): string {
  return text.length > max ? `${text.slice(0, max - 1)}…` : text
}

/** Human readable output. */
export function formatPretty(result: LintResult, options: { color?: boolean } = {}): string {
  if (options.color === false) {
    pc.createColors(false)
  }

  const lines: string[] = []

  for (const file of result.files) {
    if (file.diagnostics.length === 0) {
      continue
    }

    lines.push(pc.bold(pc.underline(file.file)))

    for (const diagnostic of file.diagnostics) {
      const position = pc.dim(`${diagnostic.line}:${diagnostic.column}`.padEnd(8))
      const severity = colorize(diagnostic.severity, LABELS[diagnostic.severity].padEnd(7))
      const rule = pc.dim(diagnostic.ruleId.padEnd(24))

      lines.push(`  ${position} ${severity} ${rule} ${diagnostic.message}`)

      if (diagnostic.help) {
        lines.push(`  ${' '.repeat(8)} ${pc.dim('→')} ${pc.dim(truncate(diagnostic.help, 140))}`)
      }
    }

    lines.push('')
  }

  const { error, warn, info } = result.counts
  const total = error + warn + info
  const filesWithFindings = result.files.filter(file => file.diagnostics.length > 0).length

  if (total === 0) {
    lines.push(pc.green(`✔ No issues found in ${result.files.length} ${result.files.length === 1 ? 'file' : 'files'}.`))
  } else {
    const summary = [
      error > 0 ? pc.red(`${error} ${error === 1 ? 'error' : 'errors'}`) : undefined,
      warn > 0 ? pc.yellow(`${warn} ${warn === 1 ? 'warning' : 'warnings'}`) : undefined,
      info > 0 ? pc.blue(`${info} info`) : undefined
    ].filter(Boolean).join(pc.dim(', '))

    lines.push(`${pc.bold('✖')} ${summary} ${pc.dim(`in ${filesWithFindings} of ${result.files.length} files`)}`)
  }

  lines.push(`${bar(result.score)} ${pc.bold(`${result.score}/100`)} ${pc.dim('vibe score')} ${pc.dim('·')} ${vibeLabel(result.score)}`)

  return lines.join('\n')
}

/** Machine readable output. */
export function formatJson(result: LintResult): string {
  return JSON.stringify({
    score: result.score,
    counts: result.counts,
    files: result.files.filter(file => file.diagnostics.length > 0),
    diagnostics: result.diagnostics
  }, null, 2)
}

/** GitHub Actions annotations. */
export function formatGithub(result: LintResult): string {
  return result.diagnostics.map((diagnostic) => {
    const command = diagnostic.severity === 'error' ? 'error' : 'warning'
    const title = `${diagnostic.ruleId} (vibe-check)`
    const message = `${diagnostic.message}${diagnostic.help ? ` ${diagnostic.help}` : ''}`

    return `::${command} file=${diagnostic.file},line=${diagnostic.line},col=${diagnostic.column},endLine=${diagnostic.endLine},endColumn=${diagnostic.endColumn},title=${title}::${message.replace(/\r?\n/g, ' ')}`
  }).join('\n')
}

export function format(result: LintResult, format: Format, options: { color?: boolean } = {}): string {
  switch (format) {
    case 'json':
      return formatJson(result)
    case 'github':
      return formatGithub(result)
    default:
      return formatPretty(result, options)
  }
}
