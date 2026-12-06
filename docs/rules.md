# Rules reference

Every rule can be configured in `vibe-check.config.json`:

```json
{
  "rules": {
    "rule-id": "off | info | warn | error",
    "another-rule": ["warn", { "option": true }]
  }
}
```

- `error` subtracts 10 points from the vibe score and makes `--fail-on error` fail.
- `warn` subtracts 4 points.
- `info` subtracts 1 point.
- `off` disables the rule.

Inline directives take precedence over the configuration file:

| Comment | Effect |
| --- | --- |
| `// vibe-check-disable-next-line rule-id` | Silences the rule on the following line. |
| `// vibe-check-disable-next-line rule-a, rule-b` | Silences several rules on the following line. |
| `// vibe-check-disable-next-line` | Silences every rule on the following line. |
| `// vibe-check-disable rule-id` | Silences the rule for the rest of the file. |
| `// vibe-check-disable` | Silences every rule for the rest of the file. |

---

## phantom-import

**Severity:** `error`

Reports imports of packages that are neither resolvable from the file nor declared in any `package.json` between the file and the filesystem root. AI assistants are very good at inventing plausible package names; this rule catches them before the first runtime error.

```ts
// ✖ the package does not exist
import { parse } from 'json-super-parser'

// ✔ installed or declared in package.json
import pc from 'picocolors'
```

Checks `import`, `export ... from`, `import()` and `require()`.

---

## missing-relative-import

**Severity:** `error`

Reports relative imports pointing to files that do not exist. A generated file that imports `./database` usually means the model never wrote `database.ts`.

```ts
// ✖ no such file
import { db } from './database'

// ✔ the file exists
import { db } from './db'
```

Extensions are resolved the same way bundlers do it: `./db`, `./db.ts`, `./db.tsx`, `./db.js`, `./db.vue`, and `index.*` files inside directories.

---

## hardcoded-secret

**Severity:** `error`

Reports well-known credential formats (OpenAI/Anthropic, GitHub, AWS, Google, Slack, Stripe, private keys) and suspicious assignments such as `const apiKey = '...'` with a long opaque value. Placeholders like `'your-api-key'` and `process.env` reads are ignored.

```ts
// ✖ leaked in git history
const token = 'ghp_abcdefghijklmnopqrstuvwxyz0123456789'

// ✔ read from the environment
const token = process.env.GITHUB_TOKEN
```

If a real credential is reported, rotate it: removing it from the file does not remove it from git history.

---

## placeholder-code

**Severity:** `warn`

Reports implementations that were never written:

```ts
// ✖
export function sync() {
  throw new Error('Not implemented')
}

export const body = 'lorem ipsum dolor sit amet'

// ✔
export function sync() {
  throw new Error('Cannot sync without an access token')
}
```

---

## empty-catch

**Severity:** `warn`

Reports `catch` blocks with an empty body. Comments do not count as handling.

```ts
// ✖
try {
  await save()
} catch (error) {}

// ✔
try {
  await save()
} catch (error) {
  logger.error('Failed to save', { error })
  throw error
}
```

---

## debug-leftover

**Severity:** `warn`

Reports `console.log`, `console.debug`, `console.info`, `console.dir`, `console.trace`, `console.table` and `debugger` statements.

Options:

| Option | Type | Description |
| --- | --- | --- |
| `allowConsole` | `boolean` | Disable the rule for console calls (it keeps `debugger`). |
| `methods` | `string[]` | Console methods to report. Defaults to `log`, `debug`, `dir`, `trace`, `table`, `info`. |

---

## dead-branch

**Severity:** `warn`

Reports `if (false)`, `while (false)` and `false ? a : b`. These usually come from a feature flag that was never wired to a real condition.

---

## assignment-in-condition

**Severity:** `warn`

Reports `=` instead of `==`/`===` inside a condition.

```ts
// ✖ always truthy, and overwrites the value
if (user = getUser()) {}

// ✔
if ((user = getUser())) {}
```

---

## ts-suppression

**Severity:** `warn`

Reports `@ts-ignore`, `@ts-nocheck`, and `@ts-expect-error` without an explanation.

```ts
// ✖
// @ts-ignore
user.profile.name

// ✔ the suppression fails as soon as the error is fixed
// @ts-expect-error: profile is optional until the migration lands
user.profile.name
```

---

## test-without-assertions

**Severity:** `warn`

Only runs on test files (`*.test.*`, `*.spec.*`, or files inside `test/`, `tests/`, `__tests__/`, `spec/`). Reports:

- tests whose callback contains no `expect`, `assert` or `should` call;
- tautological assertions such as `expect(true).toBe(true)` or `expect(1).toEqual(1)`.

```ts
// ✖ cannot fail
it('saves the user', () => {
  saveUser({})
})

// ✖ cannot fail either
it('always passes', () => {
  expect(true).toBe(true)
})

// ✔
it('saves the user', () => {
  expect(saveUser({})).toEqual({ id: 1 })
})
```

---

## skipped-test

**Severity:** `warn`

Reports `it.only`, `test.only`, `it.skip`, `test.skip` and their `describe` equivalents left in the suite.

Options:

| Option | Type | Description |
| --- | --- | --- |
| `allowSkip` | `boolean` | Allow `.skip` (`.only` is still reported). |

---

## todo-marker

**Severity:** `info`

Reports `TODO`, `FIXME`, `HACK` and `XXX` comments with their text, so they show up in CI instead of being forgotten.

---

## Writing a new rule

1. Create `src/rules/<name>.ts` exporting a `Rule` object (`id`, `description`, `severity`, `create`).
2. Use `walk(context.ast, node => ...)` and `context.report(start, end, message, help?)`.
3. Register it in `src/rules/index.ts`.
4. Add at least one positive and one negative test in `test/rules.test.ts`.
5. Document it here and in the README table.

Rules must be synchronous, deterministic and must not perform I/O beyond what the context already provides.
