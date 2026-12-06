import { describeNode, staticString, walk } from '../ast'
import type { AstNode } from '../ast'
import type { Rule, RuleContext } from './types'

const TEST_CALLEES = new Set(['it', 'test', 'specify'])
const ASSERTION_CALLEES = /^(expect|assert|should|check|verify)$/
const TAUTOLOGICAL_MATCHERS = new Set(['toBe', 'toEqual', 'toStrictEqual', 'toMatchObject', 'toBeTruthy', 'toBeDefined'])

function testName(callee: AstNode): string | undefined {
  if (callee.type === 'Identifier') {
    return callee.name
  }

  // `it.only(...)`, `test.each([...])(...)`, `it.skip(...)`...
  if (callee.type === 'MemberExpression' && callee.object?.type === 'Identifier') {
    return callee.object.name
  }

  return undefined
}

function isFunction(node: AstNode | undefined): boolean {
  return Boolean(node && (node.type === 'FunctionExpression' || node.type === 'ArrowFunctionExpression'))
}

function matcherName(callee: AstNode | undefined): string | undefined {
  if (callee?.type === 'MemberExpression' && !callee.computed) {
    return callee.property?.type === 'Identifier' ? callee.property.name : undefined
  }

  return undefined
}

/** Whether a call expression is an assertion (`expect(...)`, `assert(...)`, `t.equal(...)`). */
function isAssertionCall(node: AstNode): boolean {
  if (node.type !== 'CallExpression') {
    return false
  }

  const callee = node.callee

  if (callee?.type === 'Identifier') {
    return ASSERTION_CALLEES.test(callee.name)
  }

  if (callee?.type === 'MemberExpression' && callee.object?.type === 'Identifier') {
    return ASSERTION_CALLEES.test(callee.object.name)
  }

  return false
}

/** Inspect a test callback: report tautological assertions and missing assertions. */
function inspectTest(callback: AstNode, context: RuleContext, call: AstNode): void {
  let hasAssertion = false

  walk(callback, (child) => {
    if (isAssertionCall(child)) {
      hasAssertion = true
    }

    if (child.type !== 'CallExpression') {
      return
    }

    const matcher = matcherName(child.callee)
    // `expect(value).toBe(expected)`: the received call is the object of the matcher.
    const assertion = child.callee?.object

    if (!matcher || !TAUTOLOGICAL_MATCHERS.has(matcher) || assertion?.type !== 'CallExpression' || assertion.callee?.type !== 'Identifier' || assertion.callee.name !== 'expect') {
      return
    }

    const received = assertion.arguments?.[0]
    const expected = child.arguments?.[0]

    if (received?.type === 'Literal' && expected?.type === 'Literal' && received.value === expected.value) {
      context.report(child.start, child.end, `Tautological assertion: \`expect(${describeNode(received)}).${matcher}(${describeNode(expected)})\` always passes.`, 'Assert on the actual value produced by the code under test.')
    }
  })

  if (!hasAssertion) {
    context.report(call.start, call.end, 'This test has no assertion, it passes whatever the code does.', 'Add at least one `expect(...)` that would fail if the behavior breaks.')
  }
}

/**
 * Flag tests that cannot fail: bodies without any assertion, and tautological
 * assertions such as `expect(true).toBe(true)`.
 */
export const testWithoutAssertions: Rule = {
  id: 'test-without-assertions',
  description: 'Report tests with no assertion, and assertions that always pass.',
  severity: 'warn',
  create(context) {
    if (!context.isTestFile) {
      return
    }

    walk(context.ast, (node) => {
      if (node.type !== 'CallExpression') {
        return
      }

      const name = testName(node.callee)
      if (!name || !TEST_CALLEES.has(name)) {
        return
      }

      // With `test.each`, the test function is the last function argument.
      const callback = [...(node.arguments ?? [])].reverse().find((argument: AstNode) => isFunction(argument))

      if (callback) {
        inspectTest(callback, context, node)
      }
    })
  }
}

/** Flag skipped or focused tests left in the suite. */
export const skippedTest: Rule = {
  id: 'skipped-test',
  description: 'Report tests marked with `.only` or `.skip`.',
  severity: 'warn',
  create(context) {
    if (!context.isTestFile || context.options.allowSkip === true) {
      return
    }

    walk(context.ast, (node) => {
      if (node.type !== 'CallExpression' || node.callee?.type !== 'MemberExpression' || node.callee.object?.type !== 'Identifier') {
        return
      }

      const name = node.callee.object.name
      const modifier = node.callee.property?.name

      if (!TEST_CALLEES.has(name) || (modifier !== 'only' && modifier !== 'skip')) {
        return
      }

      const label = staticString(node.arguments?.[0])
      const suffix = label ? `: "${label}"` : ''

      context.report(node.start, node.end, `\`${name}.${modifier}\` left in the suite${suffix}.`, modifier === 'only' ? 'Remove `.only` before committing.' : 'Fix and re-enable the test, or delete it.')
    })
  }
}
