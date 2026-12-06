import { staticString, walk } from '../ast'
import type { Rule } from './types'

const TOKEN_PATTERNS: { name: string, pattern: RegExp }[] = [
  { name: 'an OpenAI/Anthropic style API key', pattern: /\b(?:sk|rk)-(?:ant-)?[A-Za-z0-9_-]{16,}\b/ },
  { name: 'a GitHub token', pattern: /\bgh[pousr]_[A-Za-z0-9]{20,}\b/ },
  { name: 'an AWS access key', pattern: /\bAKIA[0-9A-Z]{16}\b/ },
  { name: 'a Google API key', pattern: /\bAIza[0-9A-Za-z_-]{35}\b/ },
  { name: 'a Slack token', pattern: /\bxox[abprs]-[A-Za-z0-9-]{10,}\b/ },
  { name: 'a private key', pattern: /-----BEGIN [A-Z ]*PRIVATE KEY-----/ },
  { name: 'a Stripe key', pattern: /\b(?:sk|pk)_(?:live|test)_[A-Za-z0-9]{16,}\b/ }
]

const SECRET_NAME = /(api[_-]?key|apikey|secret|token|password|passwd|pwd|client[_-]?secret|access[_-]?key|private[_-]?key|auth[_-]?token)/i
const PLACEHOLDER_VALUE = /^(?:x{3,}|your[-_ ]|example|placeholder|test|dummy|fake|change[-_ ]?me|todo|<.*>|\$\{.*\})/i

function suspiciousValue(value: string): boolean {
  if (value.length < 16 || value.length > 400) {
    return false
  }

  if (PLACEHOLDER_VALUE.test(value) || /\s/.test(value) || value.includes('process.env')) {
    return false
  }

  const hasLetter = /[A-Za-z]/.test(value)
  const hasDigitOrSymbol = /[0-9_-]/.test(value)

  return hasLetter && hasDigitOrSymbol
}

/** Flag hardcoded credentials and API keys. */
export const hardcodedSecret: Rule = {
  id: 'hardcoded-secret',
  description: 'Report hardcoded API keys, tokens and passwords.',
  severity: 'error',
  create(context) {
    const reportValue = (value: string, start: number, end: number): boolean => {
      for (const { name, pattern } of TOKEN_PATTERNS) {
        if (pattern.test(value)) {
          context.report(start, end, `Looks like ${name} is hardcoded.`, 'Move the value to an environment variable and rotate the leaked credential.')
          return true
        }
      }

      return false
    }

    walk(context.ast, (node) => {
      if (node.type === 'Literal' && typeof node.value === 'string') {
        reportValue(node.value, node.start, node.end)
        return
      }

      if (node.type === 'TemplateElement') {
        reportValue(node.value?.cooked ?? node.value?.raw ?? '', node.start, node.end)
        return
      }

      if (node.type === 'VariableDeclarator' || node.type === 'AssignmentExpression') {
        const left = node.type === 'VariableDeclarator' ? node.id : node.left
        const name = left?.type === 'Identifier' ? left.name : left?.type === 'MemberExpression' && !left.computed ? left.property?.name : undefined
        const value = staticString(node.init ?? node.right)

        if (name && value && SECRET_NAME.test(name) && suspiciousValue(value) && !TOKEN_PATTERNS.some(({ pattern }) => pattern.test(value))) {
          context.report(node.start, node.end, `\`${name}\` is assigned a hardcoded credential.`, 'Read it from `process.env` (or your secret manager) instead of committing it.')
        }
      }
    })
  }
}
