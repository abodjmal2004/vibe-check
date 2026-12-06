import { parseSync } from 'oxc-parser'

/** Minimal ESTree-compatible node shape, enough for every rule in this package. */
export interface AstNode {
  type: string
  start: number
  end: number
  [key: string]: any
}

/** Comment produced by the parser. */
export interface AstComment {
  type: 'Line' | 'Block'
  value: string
  start: number
  end: number
}

export interface ParsedFile {
  program: AstNode
  comments: AstComment[]
  errors: string[]
}

/**
 * Parse a file with the OXC parser. TypeScript, JSX and the latest ECMAScript
 * syntax are supported out of the box.
 */
export function parse(filename: string, code: string): ParsedFile {
  const result = parseSync(filename, code, { sourceType: 'unambiguous' })

  return {
    program: result.program as unknown as AstNode,
    comments: (result.comments ?? []) as AstComment[],
    errors: (result.errors ?? []).map((error: any) => error?.message ?? String(error))
  }
}

/**
 * Depth-first traversal of an AST. Every object with a string `type` is
 * considered a node. `parent` links and position fields are skipped.
 */
export function walk(node: unknown, visitor: (node: AstNode) => void): void {
  if (!node || typeof node !== 'object') {
    return
  }

  if (Array.isArray(node)) {
    for (const child of node) {
      walk(child, visitor)
    }
    return
  }

  const current = node as Record<string, any>

  if (typeof current.type !== 'string') {
    return
  }

  visitor(current as AstNode)

  for (const key of Object.keys(current)) {
    if (key === 'type' || key === 'start' || key === 'end' || key === 'parent') {
      continue
    }

    const value = current[key]
    if (value && typeof value === 'object') {
      walk(value, visitor)
    }
  }
}

/** Convert offsets to 1-based line/column positions. */
export class PositionMap {
  private lineStarts: number[] = [0]

  constructor(private code: string) {
    for (let index = 0; index < code.length; index++) {
      if (code[index] === '\n') {
        this.lineStarts.push(index + 1)
      }
    }
  }

  position(offset: number): { line: number, column: number } {
    let low = 0
    let high = this.lineStarts.length - 1

    while (low < high) {
      const middle = Math.ceil((low + high) / 2)
      if (this.lineStarts[middle]! <= offset) {
        low = middle
      } else {
        high = middle - 1
      }
    }

    return { line: low + 1, column: offset - this.lineStarts[low]! + 1 }
  }
}

/** Return the static value of a string literal, template literal or identifier name. */
export function staticString(node: AstNode | null | undefined): string | undefined {
  if (!node) {
    return undefined
  }

  if (node.type === 'Literal' && typeof node.value === 'string') {
    return node.value
  }

  if (node.type === 'TemplateLiteral' && node.expressions.length === 0) {
    return node.quasis.map((quasi: AstNode) => quasi.value.cooked ?? quasi.value.raw).join('')
  }

  return undefined
}

/** Property name of a member expression, when it is static. */
export function memberName(node: AstNode): string | undefined {
  if (node.computed) {
    return staticString(node.property)
  }

  return node.property?.type === 'Identifier' ? node.property.name : undefined
}

/** Name of a function/arrow expression, used to describe findings. */
export function describeNode(node: AstNode | undefined): string {
  if (!node) {
    return 'value'
  }

  switch (node.type) {
    case 'Literal':
      return JSON.stringify(node.value)
    case 'Identifier':
      return node.name
    case 'TemplateLiteral':
      return 'template string'
    case 'CallExpression':
      return 'function call'
    case 'MemberExpression':
      return 'member expression'
    default:
      return node.type
  }
}
