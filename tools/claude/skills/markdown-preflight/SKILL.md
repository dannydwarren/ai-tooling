---
name: markdown-preflight
description: Use before pushing or opening a PR that changes markdown docs (research, design, ADRs, READMEs), to catch the mechanical defects automated reviewers flag — broken links and anchors, machine-local paths, fenced code blocks without a language, table formatting, misspelled product names. Phrasings include "lint the docs before I push", "check the markdown", "preflight the docs", "any broken links in this PR".
---

# Markdown Preflight

Mechanical doc defects are cheap to find deterministically and expensive to find by reading. Run the project's linter if it has one, then the bundled checker, and fix what they report before pushing. Judgment review (stale claims, contradictions, claims against code) is left to the PR's reviewers.

## 1. Project linter

Look for a markdown or prose linter the project configures: `.markdownlint*`, `.markdownlint-cli2.*`, `.remarkrc*`, `.vale.ini`, a `package.json` script that runs markdownlint or remark, or a hook in `.pre-commit-config.yaml`.

- Configured and runnable: run it on the changed files and report failures on changed lines.
- Configured but it will not run (missing binary, install needed, error): report the exact failure and ask whether to get the linter running or to continue with the checker only. Install nothing without that answer.
- None configured: continue with the checker.

## 2. Bundled checker

Needs only Node and git:

```bash
node <skill-dir>/check-markdown.mjs --repo . --base origin/main --head HEAD
```

It checks the changed lines of every changed markdown file:

| Rule | Finds |
| --- | --- |
| `fence-language` | Fenced code block with no language tag |
| `table-blank-line` | Table not separated from surrounding text by blank lines |
| `table-columns` | Row whose cell count differs from the header, usually an unescaped `\|` |
| `code-span-space` | Code span with a space at one end only |
| `json-invalid` | A `json` example that does not parse (elided examples are skipped) |
| `product-name` | Misspelled product names outside code |
| `local-path` | Machine-local paths (`C:/src/...`, `file://`) |
| `link-empty`, `link-missing`, `link-outside-repo` | Links with no target, a missing target file, or a target outside the repository |
| `anchor-missing` | A `#anchor` that matches no heading in the target file |
| `anchor-broken-by-pr` | An unchanged file linking to a heading this PR renamed or removed |

`--all-lines` checks whole files instead of changed lines; `--json` prints machine-readable output.

## 3. Report

List each hit as `file:line rule message`, grouped by rule, and fix them unless the user says otherwise. A heading rename that breaks inbound anchors is fixed by updating the links, not by reverting the heading.
