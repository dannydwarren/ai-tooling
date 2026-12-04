import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { staleFiles } from '../scripts/claude-memory-capture.mjs';

function captured(files) {
  const root = mkdtempSync(join(tmpdir(), 'memory-capture-'));
  for (const rel of files) {
    const [project, name] = rel.split('/');
    mkdirSync(join(root, project), { recursive: true });
    writeFileSync(join(root, project, name), 'x');
  }
  return root;
}

const item = (project, file) => ({ project, srcFile: join('src', project, file), destFile: join('dest', project, file) });

test('a captured file the machine no longer has is stale', () => {
  const root = captured(['proj-a/kept.md', 'proj-a/deleted.md']);
  try {
    const stale = staleFiles([item('proj-a', 'kept.md')], root);
    assert.deepEqual(stale.map((s) => s.rel), ['proj-a/deleted.md']);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('every file of a project whose memory is gone is stale', () => {
  const root = captured(['proj-a/kept.md', 'proj-b/one.md', 'proj-b/two.md']);
  try {
    const stale = staleFiles([item('proj-a', 'kept.md')], root);
    assert.deepEqual(stale.map((s) => s.rel).sort(), ['proj-b/one.md', 'proj-b/two.md']);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('nothing is stale when the capture matches the machine', () => {
  const root = captured(['proj-a/one.md']);
  try {
    assert.deepEqual(staleFiles([item('proj-a', 'one.md')], root), []);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('non-markdown files in the capture are left alone', () => {
  const root = captured(['proj-a/notes.txt']);
  try {
    assert.deepEqual(staleFiles([], root), []);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('project names match case-insensitively on Windows', { skip: process.platform !== 'win32' }, () => {
  const root = captured(['C--src/one.md']);
  try {
    assert.deepEqual(staleFiles([item('c--src', 'one.md')], root), []);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('a missing capture folder has nothing stale', () => {
  assert.deepEqual(staleFiles([], join(tmpdir(), 'memory-capture-does-not-exist')), []);
});
