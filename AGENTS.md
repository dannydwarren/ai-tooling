# Agent instructions for ai-tooling

- Build for any harness by default ([ADR 0008](docs/decisions/0008-harness-agnostic-by-default.md)): standing rules go in instruction files, not memory; skills use plain `SKILL.md` and harness-neutral wording, with harness-specific behaviour in its own section; deterministic work is a Node or git script.
- Run `npm run build` before pushing. It validates assets, scans for secrets and PII, and runs the tests.
- Files under `tools/` hold `{{PLACEHOLDER}}` tokens, never private values ([docs/security.md](docs/security.md)).
