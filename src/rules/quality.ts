import { describeNode, staticString, walk } from '../ast'
import type { Rule } from './types'

const PLACEHOLDER_THROW = /not\s*(yet\s*)?implemented|unimplemented|not\s*implemented\s*yet|coming\s*soon|placeholder|todo:?\s*implement|your\s*(code|implementation|logic)\s*here/i
const PLACEHOLDER_STRING = /your\s*(code|implementation|logic)\s*here|lorem\s+ipsum|replace\s*(this|me)\s*with|dummy\s*(data|implementation)/i

/** Flag `throw new Error('Not implemented')` and similar placeholders left in the code. */
export const placeholderCode: Rule = {
  id: 'placeholder-code',
  description: 'Report placeholder implementations such as `throw new Error("Not implemented")`.',
  severity: 'warn',
  create(context) {
    walk(context.ast, (node) => {
      if (node.type === 'ThrowStatement') {
        const argument = node.argument
        const value = staticString(argument?.arguments?.[0])

        if (argument?.type === 'NewExpression' && value && PLACEHOLDER_THROW.test(value)) {
          context.report(node.start, node.end, `Placeholder thrown: ${JSON.stringify(value)}.`, 'Implement the behavior instead of throwing, or remove the dead code path.')
        }
      }

      if (node.type === 'ReturnStatement') {
        const value = staticString(node.argument)

        if (value && PLACEHOLDER_STRING.test(value)) {
          context.report(node.start, node.end, `Placeholder value returned: ${JSON.stringify(value)}.`, 'Return real data or throw an explicit error.')
        }
      }

      if (node.type === 'VariableDeclarator') {
        const value = staticString(node.init)

        if (value && PLACEHOLDER_STRING.test(value) && value.length < 120) {
          context.report(node.start, node.end, `Placeholder value assigned: ${JSON.stringify(value)}.`, 'Replace the placeholder with real content.')
        }
      }
    })
  }
}

/** Flag `catch` blocks that silently swallow errors. */
export const emptyCatch: Rule = {
  id: 'empty-catch',
  description: 'Report catch blocks that swallow errors without any handling.',
  severity: 'warn',
  create(context) {
    walk(context.ast, (node) => {
      if (node.type !== 'CatchClause') {
        return
      }

      if (node.body?.body?.length === 0) {
        context.report(node.start, node.end, 'Empty catch block: the error is silently swallowed.', 'Handle the error, log it with context, or rethrow it.')
      }
    })
  }
}

const DEBUG_CONSOLE_METHODS = ['log', 'debug', 'dir', 'trace', 'table', 'info']

/** Flag `console.log`/`debugger` statements left in the code. */
export const debugLeftover: Rule = {
  id: 'debug-leftover',
  description: 'Report `console.log` calls and `debugger` statements left in the code.',
  severity: 'warn',
  create(context) {
    if (context.options.allowConsole === true) {
      return
    }

    const methods = new Set(
      Array.isArray(context.options.methods) ? context.options.methods.map(String) : DEBUG_CONSOLE_METHODS
    )

    walk(context.ast, (node) => {
      if (node.type === 'DebuggerStatement') {
        context.report(node.start, node.end, '`debugger` statement left in the code.', 'Remove it before committing.')
        return
      }

      if (node.type === 'CallExpression' && node.callee?.type === 'MemberExpression' && node.callee.object?.type === 'Identifier' && node.callee.object.name === 'console') {
        const method = node.callee.computed ? staticString(node.callee.property) : node.callee.property?.name

        if (method && methods.has(method)) {
          context.report(node.start, node.end, `Leftover \`console.${method}\` call.`, 'Remove it, or use a logger that can be configured per environment.')
        }
      }
    })
  }
}

/** Flag `if (false)` / `while (false)` style dead branches. */
export const deadBranch: Rule = {
  id: 'dead-branch',
  description: 'Report conditions that are always false, such as `if (false)`.',
  severity: 'warn',
  create(context) {
    walk(context.ast, (node) => {
      if ((node.type === 'IfStatement' || node.type === 'WhileStatement' || node.type === 'ConditionalExpression') && node.test?.type === 'Literal' && node.test.value === false) {
        context.report(node.start, node.end, 'Condition is always false, this branch is dead code.', 'Remove the branch or fix the condition.')
      }
    })
  }
}

/** Flag suspicious assignments used as conditions (`if (x = 1)`). */
export const assignmentInCondition: Rule = {
  id: 'assignment-in-condition',
  description: 'Report assignments used as a condition, a common generated-code typo.',
  severity: 'warn',
  create(context) {
    const CONDITIONS = new Set(['IfStatement', 'WhileStatement', 'DoWhileStatement', 'ForStatement', 'ConditionalExpression'])

    walk(context.ast, (node) => {
      if (!CONDITIONS.has(node.type) || !node.test) {
        return
      }

      const test = node.test
      const assignment = test.type === 'AssignmentExpression'
        ? test
        : test.type === 'LogicalExpression' && (test.left?.type === 'AssignmentExpression' || test.right?.type === 'AssignmentExpression')
          ? (test.left.type === 'AssignmentExpression' ? test.left : test.right)
          : null

      if (assignment && assignment.operator === '=') {
        context.report(assignment.start, assignment.end, `Assignment to \`${describeNode(assignment.left)}\` inside a condition.`, 'Use `===` for comparisons, or wrap the assignment in parentheses if it is intended.')
      }
    })
  }
}

/** Flag TypeScript suppression comments that hide errors instead of fixing them. */
export const tsSuppression: Rule = {
  id: 'ts-suppression',
  description: 'Report TypeScript suppressions (`@ts-ignore`, `@ts-nocheck`) and undocumented `@ts-expect-error`.',
  severity: 'warn',
  create(context) {
    for (const comment of context.comments) {
      if (/@ts-ignore\b/.test(comment.value)) {
        context.report(comment.start, comment.end, '`@ts-ignore` silences every error on the next line.', 'Use `@ts-expect-error` with a short explanation, so the suppression fails once the error is gone.')
      }

      if (/@ts-nocheck\b/.test(comment.value)) {
        context.report(comment.start, comment.end, '`@ts-nocheck` disables type checking for the whole file.', 'Fix the type errors, or narrow the suppression to the lines that need it.')
      }

      if (/@ts-expect-error\b/.test(comment.value) && !/@ts-expect-error[:\s]+\S/.test(comment.value)) {
        context.report(comment.start, comment.end, '`@ts-expect-error` without a description.', 'Explain why the error is expected, e.g. `@ts-expect-error: reka-ui types lag behind`.')
      }
    }
  }
}

const MARKERS = /\b(TODO|FIXME|HACK|XXX)\b[:\s]*(.*)$/

/** Report unfinished-work markers (todo, fixme, hack, xxx) left in the code. */
export const todoMarker: Rule = {
  id: 'todo-marker',
  description: 'Report TODO, FIXME, HACK and XXX comments.',
  severity: 'info',
  create(context) {
    for (const comment of context.comments) {
      const match = comment.value.match(MARKERS)

      if (!match) {
        continue
      }

      const text = (match[2] ?? '').trim()
      const detail = text ? `: ${text.slice(0, 80)}` : '.'

      context.report(comment.start, comment.end, `${match[1]} marker${detail}`, 'Turn it into a tracked issue, or finish the work before merging.')
    }
  }
}
