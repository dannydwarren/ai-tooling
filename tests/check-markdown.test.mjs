import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { checkText, collectAnchors, slugify } from '../tools/claude/skills/markdown-preflight/check-markdown.mjs';

const rules = (text, opts) => checkText(text, opts).map((f) => `${f.line}:${f.rule}`);

test('slugs follow GitHub heading anchors', () => {
  assert.equal(slugify('OQ-D9: List endpoint scope — which filters? — RESOLVED'), 'oq-d9-list-endpoint-scope--which-filters--resolved');
  assert.equal(slugify('Use `isArchived` (v1)'), 'use-isarchived-v1');
  assert.equal(slugify('snake_case_heading'), 'snake_case_heading');
});

test('duplicate headings get numbered anchors and fenced headings are ignored', () => {
  const anchors = collectAnchors('# Notes\n## Notes\n```md\n# Not a heading\n```\n');
  assert.deepEqual([...anchors].sort(), ['notes', 'notes-1']);
});

test('a fence without a language is reported once, at the opening line', () => {
  assert.deepEqual(rules('text\n\n```\ncode\n```\n'), ['3:fence-language']);
  assert.deepEqual(rules('```sql\nselect 1\n```\n'), []);
});

test('tables need blank lines around them', () => {
  const md = 'Intro:\n| a | b |\n| --- | --- |\n| 1 | 2 |\nAfter\n';
  assert.deepEqual(rules(md), ['2:table-blank-line', '4:table-blank-line']);
  assert.deepEqual(rules('Intro\n\n| a | b |\n| --- | --- |\n| 1 | 2 |\n\nAfter\n'), []);
});

test('an unescaped pipe inside a cell splits the row', () => {
  const md = '\n| param | values |\n| --- | --- |\n| related | `{0|1}` |\n| ok | `{0\\|1}` |\n';
  assert.deepEqual(rules(md), ['4:table-columns']);
});

test('a code span with a space at one end is reported, balanced padding is not', () => {
  assert.deepEqual(rules('Use ` foo` here.\n'), ['1:code-span-space']);
  assert.deepEqual(rules('Use ` `` ` and `a` and `b` here.\n'), []);
});

test('product names are checked outside code only', () => {
  assert.deepEqual(rules('Stored in ElasticSearch.\n'), ['1:product-name']);
  assert.deepEqual(rules('Calls `ElasticSearchClient` and Elasticsearch.\n'), []);
});

test('machine-local paths and empty links are reported', () => {
  assert.deepEqual(rules('See [code](C:/src/repo/file.cs).\n'), ['1:local-path']);
  assert.deepEqual(rules('See [ticket]().\n'), ['1:link-empty']);
});

test('invalid JSON examples are reported, elided ones are not', () => {
  assert.deepEqual(rules('```json\n{ "a": 1, }\n```\n'), ['1:json-invalid']);
  assert.deepEqual(rules('```json\n{ "a": 1, ... }\n```\n'), []);
});

test('links resolve against the repository and anchors against the target file', () => {
  const root = mkdtempSync(join(tmpdir(), 'check-markdown-'));
  try {
    mkdirSync(join(root, 'docs'));
    writeFileSync(join(root, 'docs', 'other.md'), '# Decision — RESOLVED\n');
    const md = [
      '[ok](other.md#decision--resolved)',
      '[stale](other.md#decision)',
      '[gone](missing.md)',
      '[self](#intro)',
      '[out](../../elsewhere/x.md)',
      '# Intro',
    ].join('\n');
    assert.deepEqual(rules(md, { file: 'docs/doc.md', repoRoot: root }), [
      '2:anchor-missing',
      '3:link-missing',
      '5:link-outside-repo',
    ]);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('only the requested lines are reported', () => {
  const md = '```\na\n```\n\n```\nb\n```\n';
  assert.deepEqual(rules(md, { lines: new Set([5]) }), ['5:fence-language']);
});
