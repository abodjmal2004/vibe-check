import pc from 'picocolors'
import type { Diagnostic, LintResult } from './types'

export type Format = 'pretty' | 'json' | 'github'

type Colors = ReturnType<typeof pc.createColors>

const LABELS = {
  error: 'error',
  warn: 'warning',
  info: 'info'
} as const

function colorize(c: Colors, severity: Diagnostic['severity'], text: string): string {
  if (severity === 'error') {
    return c.red(text)
  }

  if (severity === 'warn') {
    return c.yellow(text)
  }

  return c.blue(text)
}

function vibeLabel(c: Colors, score: number): string {
  if (score >= 70) {
    return c.green(score >= 90 ? 'clean' : 'decent')
  }

  if (score >= 50) {
    return c.yellow('questionable')
  }

  return c.red(score >= 25 ? 'suspicious' : 'slop')
}

function bar(c: Colors, score: number, width = 20): string {
  const filled = Math.round((score / 100) * width)
  const filledBar = '█'.repeat(filled)
  const emptyBar = '░'.repeat(width - filled)

  if (score >= 70) {
    return c.green(filledBar) + c.dim(emptyBar)
  }

  if (score >= 40) {
    return c.yellow(filledBar) + c.dim(emptyBar)
  }

  return c.red(filledBar) + c.dim(emptyBar)
}

function truncate(text: string, max: number): string {
  return text.length > max ? `${text.slice(0, max - 1)}…` : text
}

/** Human readable output. */
export function formatPretty(result: LintResult, options: { color?: boolean } = {}): string {
  const c = pc.createColors(options.color ?? pc.isColorSupported)
  const lines: string[] = []

  for (const file of result.files) {
    if (file.diagnostics.length === 0) {
      continue
    }

    lines.push(c.bold(c.underline(file.file)))

    for (const diagnostic of file.diagnostics) {
      const position = c.dim(`${diagnostic.line}:${diagnostic.column}`.padEnd(8))
      const severity = colorize(c, diagnostic.severity, LABELS[diagnostic.severity].padEnd(7))
      const rule = c.dim(diagnostic.ruleId.padEnd(24))

      lines.push(`  ${position} ${severity} ${rule} ${diagnostic.message}`)

      if (diagnostic.help) {
        lines.push(`  ${' '.repeat(8)} ${c.dim('→')} ${c.dim(truncate(diagnostic.help, 140))}`)
      }
    }

    lines.push('')
  }

  const { error, warn, info } = result.counts
  const total = error + warn + info
  const filesWithFindings = result.files.filter(file => file.diagnostics.length > 0).length

  if (total === 0) {
    lines.push(c.green(`✔ No issues found in ${result.files.length} ${result.files.length === 1 ? 'file' : 'files'}.`))
  } else {
    const summary = [
      error > 0 ? c.red(`${error} ${error === 1 ? 'error' : 'errors'}`) : undefined,
      warn > 0 ? c.yellow(`${warn} ${warn === 1 ? 'warning' : 'warnings'}`) : undefined,
      info > 0 ? c.blue(`${info} info`) : undefined
    ].filter(Boolean).join(c.dim(', '))

    lines.push(`${c.bold('✖')} ${summary} ${c.dim(`in ${filesWithFindings} of ${result.files.length} files`)}`)
  }

  lines.push(`${bar(c, result.score)} ${c.bold(`${result.score}/100`)} ${c.dim('vibe score')} ${c.dim('·')} ${vibeLabel(c, result.score)}`)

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
