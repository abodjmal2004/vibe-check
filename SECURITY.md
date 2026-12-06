# Security policy

## Supported versions

| Version | Supported |
| --- | --- |
| 1.x | Yes |
| < 1.0 | No |

## Reporting a vulnerability

Please do **not** open a public issue for security problems. Report them privately through [GitHub Security Advisories](https://github.com/abodjmal2004/vibe-check/security/advisories/new) or by email to bda444693@gmail.com.

Include:

- a description of the issue and its impact,
- the version of vibe-check affected,
- a minimal reproduction (file contents and command used),
- any suggested fix.

You can expect an acknowledgement within 72 hours and a fix or mitigation plan within 14 days. Credit will be given in the release notes unless you prefer to stay anonymous.

## Scope

vibe-check is a local static analysis tool. It reads files from disk, parses them and prints a report. It does not execute analyzed code, does not make network requests, and never writes to the analyzed project.

The following are in scope:

- arbitrary code execution while linting a file,
- path traversal outside the linted directory,
- command injection through configuration or CLI arguments,
- crashes that leak file contents of files outside the linted directory.

The following are out of scope:

- false positives or false negatives in rule detection (open a regular issue),
- findings on intentionally malicious sample code that are not executed.
