---
name: verify-decision-against-code
description: Use when a design decision, decision spec or research conclusion states how code behaves — access rules and grants, which component writes or reads a field, events and payloads, defaults and fallbacks, pipeline steps — and is about to be recorded or fanned out into docs, tickets or agents. Phrasings include "verify the decision spec", "check this decision against the code", "is this spec right before we update the docs", "before I dispatch the doc agents".
---

# Verify a Decision Against Code

## Overview

When a decision is written into many docs, the docs agree with each other and with the decision. If the decision misstates the code, every doc inherits the error and a consistency review passes. The check that catches it is the decision against the source, done once, before the fan-out.

This is one reviewer reading the decision and the code. No fan-out, no doc review.

## Inputs

- The decision text: a spec file, a section of a doc, or the decision as stated in the conversation.
- The repos it describes. Sibling clones next to the current repo (`../<repo>`) are read in place; otherwise `gh api repos/<owner>/<repo>/contents/<path>?ref=<ref>`.

## Process

1. **Extract the claims.** List every statement in the decision about how code, schema, configuration or data behaves. Number them C1, C2…, quoting each.
2. **Open the source for each claim** and cite `repo:path:line`. Note the version read (`git -C <repo> log -1 --format='%h %cd'`). When the decision pins a commit, read at that commit.
3. **Compare complete sets, not examples.**
   - A list of who has access: list every rule in the authorization chain and every grant each rule makes, then compare that list one for one with the decision's list. A grant the code makes and the decision omits is a contradiction. A collective term in the decision ("group managers", "related users") counts only for the members it names: when the code grants managers of owners, of the rep and of subcontractors and the decision says "managers of the creator", the verdict is Incomplete even if a reader could stretch the term.
   - A default, fallback or condition: list every branch the code has (each `??`, `||`, `if`, `switch` arm, early return). A decision that names some branches and omits others is wrong even though what it names is true.
   - A "which writers/readers" claim: search for every writer or reader of the field, not just the one the decision cites.
4. **Try to break each absolute.** For every "always", "never", "only", "every" and unconditional outcome, look for the counterexample in code: another caller, another writer, a service principal, a bulk path, a missing field.
5. **Walk the flows.** For each step list or pipeline in the decision, write a table per path (single record, bulk, redelivery, each population the decision names): step, reads, from where, writes, on failure. Every input must exist when its step runs; writes that must commit together need a stated transaction or outbox boundary.
6. **No queries.** Do not run warehouse, log or production queries. When the decision cannot be settled without data the repo does not hold, return a data request: what to measure, which claim depends on it, why the code cannot answer it. A wish for fresher numbers is not a data request.

## Output

```markdown
## Decision check: <decision name>

| ID | Claim (quoted) | Source read | Verdict | Fix to the decision |
| --- | --- | --- | --- | --- |
| C3 | "`messageType` defaults to the queue name" | worker-lib:src/amqp.js:28 @a1b2c3d | Incomplete: falls back to the queue, then to the routing key when no queue is configured | State both fallbacks |

Data requests: <none | R1 …>
Not located: <claims whose source could not be found, one line>
```

Verdicts: **Holds**, **Contradicted**, **Incomplete** (true but omits a branch or grant), **Possible drift** (only a newer version could be read and it differs), **Not located**. Only Contradicted and Incomplete need a change before the decision is fanned out.

## Red flags

- Every doc agrees with the decision. That is not evidence; it is what an unverified decision produces.
- You checked the grant the decision names and not the rest of the chain.
- A claim names a class, rule, worker or table that nobody opened.
- A flow was checked on the single-record path only.
