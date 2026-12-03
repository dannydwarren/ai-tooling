---
name: research-doc-decisions
description: Use when recording a decision in research or design docs, fanning a decision out to several docs, tickets or agents, or preparing a research or design doc PR. Phrasings include "record the decision", "update the docs to match the decision", "propagate this across the research", "dispatch agents to update the docs", "get the research PR ready".
---

# Research Doc Decisions

Rules for changing research and design docs so a decision lands correctly everywhere it is stated.

## Before fanning a decision out

Verify every statement the decision makes about code behaviour (access rules, writers and readers of a field, events, defaults, pipeline steps) against the source, using the `verify-decision-against-code` skill. Fix the decision first. Docs that agree with each other prove nothing when the decision itself misstates the code.

## While propagating it

- Recording a decision is more than filling its Decision line. The decision's own plain-language, options and recommendation lines change with it, as do contract sections, plans, sibling docs, error codes and tracking files. Only dated iteration and change logs keep their wording.
- Search every ID, field, value and rule the decision affects across the docs, with the exact identifiers and with paraphrases, and read the section around each hit. Update every hit in the same pass. One phrase is not enough: the same rule is written in different words across docs.
- When several agents edit docs in parallel, assign each cross-cutting rule to one writer. The others cite that rule instead of restating it.
- An agent doing the propagation returns the hits it left unchanged, each with its reason. Check that list before reporting the decision applied.

## Before pushing

Run the `markdown-preflight` skill and fix what it reports.
