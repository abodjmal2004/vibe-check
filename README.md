<p align="center"><img src="assets/banner.png" alt="vibe-check" width="100%"></p>

<p align="center">
  <img src="https://raw.githubusercontent.com/abodjmal2004/vibe-check/main/.github/banner.svg" alt="vibe-check" width="640">
</p>

<h1 align="center">vibe-check</h1>

<p align="center">
  Catch AI-generated slop <em>before</em> it ships.
</p>

<p align="center">
  <a href="https://www.npmjs.com/package/vibe-check-lint"><img alt="npm version" src="https://img.shields.io/npm/v/vibe-check-lint?color=0ea5e9&label=npm"></a>
  <a href="https://www.npmjs.com/package/vibe-check-lint"><img alt="npm downloads" src="https://img.shields.io/npm/dm/vibe-check-lint?color=0ea5e9"></a>
  <a href="https://github.com/abodjmal2004/vibe-check/actions/workflows/ci.yml"><img alt="CI" src="https://img.shields.io/github/actions/workflow/status/abodjmal2004/vibe-check/ci.yml?branch=main&label=CI"></a>
  <a href="https://github.com/abodjmal2004/vibe-check/blob/main/LICENSE"><img alt="license" src="https://img.shields.io/npm/l/vibe-check-lint?color=blue"></a>
  <a href="https://nodejs.org"><img alt="node" src="https://img.shields.io/node/v/vibe-check-lint?color=success"></a>
</p>

---

AI coding assistants are great at producing code that **looks** right: it compiles, the tests are green, the comments are confident. It is also great at producing code that imports packages that do not exist, silently swallows every error, ships `console.log` to production, and writes tests that can never fail.

`vibe-check` is a fast, deterministic linter for exactly those smells. No AI inside, no network calls, no telemetry: just an AST, a set of opinions and a score.

```bash
npx vibe-check-lint
```

```
src/api/users.ts
  2:20     error   phantom-import           "lodash" is not installed and not declared in package.json.
           → Remove the import, or run `npm install lodash` (or `npm install -D` if it is only needed at build time).
  3:24     error   missing-relative-import  "./helpers" does not exist relative to this file.
           → Create the missing file, or fix the import path.
  7:3      warning debug-leftover           Leftover `console.log` call.
           → Remove it, or use a logger that can be configured per environment.
  14:3     warning placeholder-code         Placeholder thrown: "Not implemented".
           → Implement the behavior instead of throwing, or remove the dead code path.

✖ 2 errors, 2 warnings in 1 of 1 files
████████████████░░░░ 72/100 vibe score · decent
```

Exit code is `1` when something serious is found, so it works as a CI gate out of the box.

## Why

Reviewing generated code is different from reviewing human code. The model is rarely wrong about syntax; it is wrong about **intent**:

| Smell | What it looks like | Why it hurts |
| --- | --- | --- |
| Phantom imports | `import { parse } from 'some-utils'` | The package does not exist. It only worked because the file was never imported. |
| Missing files | `import { db } from './database'` | The model invented a module that was never written. |
| Placeholder code | `throw new Error('Not implemented')` | The happy path was implemented, the rest was not. |
| Silent failures | `try { ... } catch (e) {}` | Bugs disappear instead of being reported. |
| Empty tests | `it('works', () => { save() })` | Green CI, zero confidence. |
| Tautological tests | `expect(true).toBe(true)` | The test can never fail. |
| Debug leftovers | `console.log`, `debugger` | Noise in production logs. |
| Suppressions | `// @ts-ignore`, `@ts-nocheck` | Type errors are hidden instead of fixed. |
| Hardcoded secrets | `const apiKey = 'sk-...'` | Credentials end up in git history. |

`vibe-check` finds these in milliseconds, with zero configuration, on JavaScript, TypeScript, JSX and TSX.

## Install

```bash
# Run it once
npx vibe-check-lint

# Or add it to the project
npm install -D vibe-check-lint
pnpm add -D vibe-check-lint
yarn add -D vibe-check-lint
```

Requires Node.js 20 or newer. The package is published as `vibe-check-lint` because the name `vibe-check` is too close to an existing package on the registry; the command it installs is still `vibe-check`.

## Try it in 30 seconds

The repository ships two versions of the same order service. The first one is what a model produces when it is in a hurry, the second one is the same feature written properly:

```bash
git clone https://github.com/abodjmal2004/vibe-check
cd vibe-check
pnpm install && pnpm build

node dist/bin.js examples/sloppy   # 5 errors, 10 warnings, score 9/100, exit code 1
node dist/bin.js examples/clean    # no issues, score 100/100, exit code 0
```

Every finding points at the exact line and tells you how to fix it. Nothing is sent anywhere: the analysis happens on your machine.

## Usage

```bash
vibe-check                          # lint the current project
vibe-check src "packages/*/src"     # lint specific folders or globs
vibe-check --format json            # machine readable output
vibe-check --fail-on warn           # also fail on warnings
vibe-check --min-score 80           # fail when the vibe score is below 80
vibe-check --list-rules             # print every rule
```

| Option | Description | Default |
| --- | --- | --- |
| `--format <pretty\|json\|github>` | Output format. `github` emits workflow annotations. | `pretty` |
| `--fail-on <error\|warn\|never>` | Severity that makes the command exit with code `1`. | `error` |
| `--min-score <0-100>` | Also fail when the score is below this value. | – |
| `--config <path>` | Configuration file. | `vibe-check.config.json` |
| `--init` | Create a starter configuration and print its path. | – |
| `--ignore <patterns>` | Extra glob patterns to ignore, comma separated. Repeatable. | – |
| `--max-files <number>` | Stop after linting this many files. | no limit |
| `--no-color` | Disable colors. | auto |

Exit codes: `0` clean, `1` findings above the threshold, `2` invalid usage or configuration.

By default every file matching `**/*.{js,jsx,mjs,cjs,ts,tsx,mts,cts}` is linted. `node_modules`, `dist`, `build`, `coverage`, `.nuxt`, `.output`, `.next` and declaration files are always ignored.

## Rules

| Rule | Severity | What it catches |
| --- | --- | --- |
| [`phantom-import`](docs/rules.md#phantom-import) | error | Imports of packages that are neither installed nor declared in `package.json`. |
| [`missing-relative-import`](docs/rules.md#missing-relative-import) | error | Relative imports pointing to files that do not exist. |
| [`hardcoded-secret`](docs/rules.md#hardcoded-secret) | error | API keys, tokens and passwords committed in source. |
| [`placeholder-code`](docs/rules.md#placeholder-code) | warn | `throw new Error('Not implemented')`, `'lorem ipsum'`, and similar placeholders. |
| [`empty-catch`](docs/rules.md#empty-catch) | warn | `catch` blocks that swallow errors. |
| [`debug-leftover`](docs/rules.md#debug-leftover) | warn | `console.log`, `console.debug` and `debugger` statements. |
| [`dead-branch`](docs/rules.md#dead-branch) | warn | Conditions that are always `false`. |
| [`assignment-in-condition`](docs/rules.md#assignment-in-condition) | warn | `if (user = getUser())` typos. |
| [`ts-suppression`](docs/rules.md#ts-suppression) | warn | `@ts-ignore`, `@ts-nocheck`, undocumented `@ts-expect-error`. |
| [`test-without-assertions`](docs/rules.md#test-without-assertions) | warn | Tests without assertions and tautological assertions. |
| [`skipped-test`](docs/rules.md#skipped-test) | warn | `it.only` and `it.skip` left in the suite. |
| [`todo-marker`](docs/rules.md#todo-marker) | info | `TODO`, `FIXME`, `HACK` and `XXX` comments. |

The **vibe score** starts at 100 and subtracts 10 per error, 4 per warning and 1 per info. It is a quick signal, not a quality metric: a score of 100 means "nothing obviously generated", not "perfect code".

## Configuration

Run `vibe-check --init` to create `vibe-check.config.json` beside the nearest `package.json`, or in the current directory if none is found. The command prints the path and refuses to overwrite an existing file. The starter uses a `$comment` field for guidance so it stays valid JSON.

Run `vibe-check` from the directory containing the config or pass its path with `--config`. Here is an example configuration:

```json
{
  "include": ["src/**/*.ts", "packages/*/src/**/*.ts"],
  "ignore": ["**/*.generated.ts", "**/migrations/**"],
  "rules": {
    "todo-marker": "off",
    "debug-leftover": ["warn", { "allowConsole": true }],
    "ts-suppression": "error"
  },
  "failOn": "error",
  "minScore": 70
}
```

Every rule accepts `off`, `info`, `warn` or `error`, or a `[severity, options]` tuple.

## Silencing a finding

Some lines are wrong on purpose: a fixture, a migration script, a test that ships a fake token. Silence a single line or the rest of the file, for one rule or all of them:

```ts
// vibe-check-disable-next-line hardcoded-secret
const fakeToken = 'ghp_abcdefghijklmnopqrstuvwxyz0123456789'

// vibe-check-disable-next-line debug-leftover, todo-marker
console.log('the queue is empty') // TODO: replace with structured logging

// vibe-check-disable todo-marker
```

`vibe-check-disable` without a list silences every rule, and a bare `vibe-check-disable` at the top of a file silences the whole file. Directives are checked before the score is computed, so a silenced finding does not lower the score.

## CI

### GitHub Actions

The repository ships a composite action:

```yaml
      - uses: abodjmal2004/vibe-check@v1
        with:
          paths: src
          fail-on: warn
          min-score: 80
```

Or run it directly, without the action:

```yaml
name: vibe-check
on: [pull_request]

jobs:
  vibe-check:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: 22
      - run: npx vibe-check-lint --format github
```

With `--format github`, every finding becomes an annotation on the pull request diff.

### Any other CI

```bash
npx vibe-check-lint --fail-on warn --min-score 80
```

## Programmatic API

```ts
import { lint, lintText } from 'vibe-check'

const result = await lint(['src'], { failOn: 'warn' })
console.log(result.score, result.counts)

const file = lintText('console.log(1)', { filename: 'src/a.ts' })
console.log(file.diagnostics)
```

`lint()` and `lintText()` never exit the process and never write to stdout, so they are safe to use inside editors, bots and custom pipelines.

## Editor integration

Any editor that can run a command can run `vibe-check --format json` on save. The JSON output is stable and versioned with the package.

## Contributing

New rules are the best way to contribute, and every rule lives in its own file under [`src/rules`](src/rules) with a matching test in [`test/rules.test.ts`](test/rules.test.ts).

```bash
git clone https://github.com/abodjmal2004/vibe-check
cd vibe-check
pnpm install
pnpm test        # 68 tests, no network
pnpm build
```

Read [CONTRIBUTING.md](CONTRIBUTING.md) for the rule checklist, and look for issues labelled [`good first issue`](https://github.com/abodjmal2004/vibe-check/labels/good%20first%20issue).

## Philosophy

- **Deterministic.** Same input, same output. No model calls, no randomness.
- **Offline.** No network access at runtime. Your code never leaves your machine.
- **Fast.** Built on [OXC](https://oxc.rs), the parser used by the fastest JavaScript tooling.
- **Low noise.** Every rule targets a smell that a human reviewer would flag, not a style preference.
- **Composable.** JSON output, a clean API and a score you can gate on.

## License

[MIT](LICENSE) © Abd Alrahman Shohada
