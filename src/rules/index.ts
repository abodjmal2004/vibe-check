import { missingRelativeImport, phantomImport } from './imports'
import { assignmentInCondition, deadBranch, debugLeftover, emptyCatch, placeholderCode, todoMarker, tsSuppression } from './quality'
import { hardcodedSecret } from './secrets'
import { skippedTest, testWithoutAssertions } from './tests'
import type { Rule } from './types'

/** Every rule shipped with vibe-check, in reporting order. */
export const rules: Rule[] = [
  phantomImport,
  missingRelativeImport,
  placeholderCode,
  emptyCatch,
  debugLeftover,
  deadBranch,
  assignmentInCondition,
  tsSuppression,
  todoMarker,
  testWithoutAssertions,
  skippedTest,
  hardcodedSecret
]

/** Rules indexed by id. */
export const ruleMap = new Map(rules.map(rule => [rule.id, rule]))

export type { Rule, RuleContext } from './types'
