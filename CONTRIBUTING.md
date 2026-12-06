# Contributing to vibe-check

Thanks for taking the time to contribute! Every rule, message improvement and bug report makes the tool more useful for everyone shipping generated code.

## Code of conduct

This project follows the [Contributor Covenant](CODE_OF_CONDUCT.md). By participating, you agree to uphold it.

## Setup

```bash
git clone https://github.com/abodjmal2004/vibe-check
cd vibe-check
pnpm install
pnpm test        # run the test suite
pnpm typecheck   # type-check everything
pnpm build       # build dist/
```

Node.js 20 or newer and pnpm are required. There is no network access at runtime: the test suite runs fully offline.

## Project layout

```
src/
  ast.ts        parser wrapper, AST walker, position helpers
  resolve.ts    Node resolution and package.json lookup
  lint.ts       file discovery, rule runner, scoring
  config.ts     vibe-check.config.json loading
  report.ts     pretty / json / github formatters
  cli.ts        argument parsing and the run() entry point
  rules/        one file per rule
test/           vitest suites and fixtures
docs/rules.md   rule reference
```

## Adding a rule

A rule is a small object:

```ts
import { walk } from '../ast'
import type { Rule } from './types'

export const myRule: Rule = {
  id: 'my-rule',
  description: 'Report something that reviewers always catch.',
  severity: 'warn',
  create(context) {
    walk(context.ast, (node) => {
      if (node.type === 'DebuggerStatement') {
        context.report(node.start, node.end, 'Found it.', 'Do this instead.')
      }
    })
  }
}
```

Checklist before opening a pull request:

1. The rule reports a **real** problem, not a style preference.
2. The message says what is wrong, the help says how to fix it.
3. It has at least one positive test and one negative test in `test/rules.test.ts`.
4. It is registered in `src/rules/index.ts`.
5. It is documented in `docs/rules.md` and in the README table.
6. `pnpm test`, `pnpm typecheck` and `pnpm build` pass.

Rules must be synchronous, deterministic, and must not touch the network.

## Adding an option

Options are read from `context.options` and documented in `docs/rules.md` under the rule. Add a test that exercises both the default and the configured behavior.

## Commit messages

This project uses [Conventional Commits](https://www.conventionalcommits.org):

```
feat(rules): add no-empty-interface
fix(cli): do not fail when there are no files
docs: explain the vibe score
test: cover nested test.each calls
```

## Pull requests

- Keep pull requests focused: one rule or one fix per PR.
- Link the issue it resolves with `Resolves #123`.
- Add a short description of the behavior before and after.

## Reporting bugs

Open an issue with:

- the version of `vibe-check` (`npx vibe-check --version`),
- the input that triggers the problem (a minimal snippet is perfect),
- the output you got and the output you expected.

## Security

Please do not open a public issue for security problems, see [SECURITY.md](SECURITY.md).
