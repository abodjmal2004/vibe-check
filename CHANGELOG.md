# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

## [1.1.0] - 2026-12-27

### Added

- `vibe-check --init` creates a starter `vibe-check.config.json` next to the nearest `package.json` (or in the current directory) and never overwrites an existing file. Thanks [@stefanraito](https://github.com/stefanraito) for [#15](https://github.com/abodjmal2004/vibe-check/pull/15)!

## [1.0.0] - 2026-12-07

First stable release.

### Added

- Inline suppression directives: `vibe-check-disable-next-line` and `vibe-check-disable`, optionally restricted to a list of rule ids.
- `examples/sloppy` and `examples/clean`, two versions of the same order service, with a regression test that keeps them honest.
- A composite GitHub Action (`action.yml`) with `paths`, `fail-on`, `min-score`, `format` and `args` inputs.
- CI on Ubuntu, macOS and Windows with Node 20, 22 and 24, CodeQL analysis and Dependabot updates.

### Fixed

- The pretty formatter ignored `color: false` and used the detected terminal support instead.
- Directory arguments are expanded to source files only, so `package.json` files are no longer parsed as JavaScript.
- Windows paths are normalized before globbing, and `node_modules` lookups work with backslash separators.

### Changed

- The package is published as `vibe-check-lint` because the names `vibe-check` and `vibe-check-cli` are too close to existing packages. The installed command is still `vibe-check`.

## [0.1.0] - 2026-12-06

### Added

- CLI (`vibe-check`, `vibe-check lint`, `vibe-check rules`) with `--format pretty|json|github`, `--fail-on error|warn|never`, `--min-score`, `--config`, `--ignore`, `--max-files`, `--no-color` and `--list-rules`.
- Import rules: `phantom-import`, `missing-relative-import`.
- Code quality rules: `placeholder-code`, `empty-catch`, `debug-leftover`, `dead-branch`, `assignment-in-condition`, `ts-suppression`.
- Test rules: `test-without-assertions` (including tautological assertions), `skipped-test`.
- Security rule: `hardcoded-secret`.
- Hygiene rule: `todo-marker`.
- `vibe-check.config.json` support with per-rule severity and options.
- Vibe score output (0–100) with error/warn/info weights.
- Programmatic API: `lint`, `lintText`, `findFiles`, `normalizeConfig`.

[Unreleased]: https://github.com/abodjmal2004/vibe-check/compare/v1.0.0...HEAD
[1.0.0]: https://github.com/abodjmal2004/vibe-check/releases/tag/v1.0.0
[0.1.0]: https://github.com/abodjmal2004/vibe-check/releases/tag/v0.1.0
