# ADR 0008: Harness-agnostic by default

## Status

Accepted, 2026-12-03

## Context

Everything in this repo was built for one harness: instructions live in `~/.claude/CLAUDE.md`, skills in
`~/.claude/skills/`, hooks in `~/.claude/settings.json`, and some knowledge in Claude's per-project memory.
Other harnesses read other files. `AGENTS.md` is the instruction file most of them share, and the
`SKILL.md` format is read by several.

Two problems follow from tying the content to one harness:

- **Moving harnesses means rewriting.** Rules, skills and scripts written in one harness's vocabulary
  (its tool names, its subagent API, its memory store) do not carry over.
- **Memory is not a dependable home for rules.** Per-project memory is recalled selectively and is
  specific to one harness. A rule that must always apply belongs in an instruction file that is always
  loaded.

## Decision

**New content is written so any harness can use it, and placed where a harness-neutral home exists.**

- Standing rules go in instruction files (`CLAUDE.md` today, `AGENTS.md` as the target), not in memory.
- Rules that apply only to one kind of work live in a skill, and the instruction file routes to it: one
  always-loaded line names the work and the skill to load before starting. Skills are not relied on to
  activate by description alone.
- Skills use the plain `SKILL.md` format and describe their process in harness-neutral terms ("dispatch a
  reviewer", "read the file"). Behaviour that is specific to one harness is isolated in a clearly named
  section, not spread through the text.
- Deterministic work is done by scripts that need only Node and git, so it runs the same under any
  harness, in a hook, or by hand.
- This repo's own agent instructions live in `AGENTS.md`; `CLAUDE.md` imports it.

The global `CLAUDE.md` stays the live instruction file until it moves to a global `AGENTS.md`; that
migration is its own decision.

## Consequences

### Good

- A rule or skill written today does not need rewriting to move harnesses.
- Rules that must always apply sit in always-loaded files.

### Bad / accepted costs

- Harness-specific features (subagent fan-out, hook events, plugin manifests) still need harness-specific
  wiring; those parts are kept small and separate rather than avoided.
- Until the global move to `AGENTS.md`, the global rules are read only by Claude Code.

## Alternatives considered

- **Keep building for Claude Code only.** Fastest today, and every piece would need rework later.
- **Move the global `CLAUDE.md` to `AGENTS.md` now.** The installer and capture scripts assume
  `CLAUDE.md`, and each harness's global instruction path has to be checked; that move needs its own
  plan.
