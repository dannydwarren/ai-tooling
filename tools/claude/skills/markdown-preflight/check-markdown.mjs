#!/usr/bin/env node
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, resolve, relative } from 'node:path';
import { pathToFileURL } from 'node:url';

const PRODUCT_NAMES = {
  ElasticSearch: 'Elasticsearch',
  Github: 'GitHub',
  Javascript: 'JavaScript',
  Typescript: 'TypeScript',
  Postgresql: 'PostgreSQL',
  Mongodb: 'MongoDB',
  Rabbitmq: 'RabbitMQ',
  Nodejs: 'Node.js',
};

export function slugify(heading) {
  return heading
    .trim()
    .toLowerCase()
    .replace(/<[^>]+>/g, '')
    .replace(/[^\p{L}\p{N}\s_-]/gu, '')
    .replace(/\s/g, '-');
}

function headingText(raw) {
  return raw.replace(/\[([^\]]*)\]\([^)]*\)/g, '$1');
}

export function collectAnchors(text) {
  const anchors = new Set();
  const counts = new Map();
  let inFence = false;
  for (const line of text.split(/\r?\n/)) {
    if (/^\s*(```|~~~)/.test(line)) { inFence = !inFence; continue; }
    if (inFence) continue;
    const m = line.match(/^#{1,6}\s+(.*?)\s*#*\s*$/);
    if (m) {
      const base = slugify(headingText(m[1]));
      const n = counts.get(base) ?? 0;
      anchors.add(n === 0 ? base : `${base}-${n}`);
      counts.set(base, n + 1);
    }
    for (const a of line.matchAll(/<a\s+(?:name|id)=["']([^"']+)["']/gi)) anchors.add(a[1].toLowerCase());
  }
  return anchors;
}

function stripCodeSpans(line) {
  return line.replace(/(`+)(?:(?!\1).)+\1/g, (m) => ' '.repeat(m.length));
}

function cellCount(row) {
  let s = row.trim();
  if (s.startsWith('|')) s = s.slice(1);
  if (s.endsWith('|') && !s.endsWith('\\|')) s = s.slice(0, -1);
  let n = 1;
  for (let i = 0; i < s.length; i++) {
    if (s[i] === '\\') { i++; continue; }
    if (s[i] === '|') n++;
  }
  return n;
}

const isTableRow = (line) => /^\s*\|.*\|\s*$/.test(line);
const isDelimiter = (line) => /^\s*\|?\s*:?-{3,}:?\s*(\|\s*:?-{3,}:?\s*)*\|?\s*$/.test(line);

export function checkText(text, { file = 'doc.md', repoRoot = null, lines: only = null } = {}) {
  const findings = [];
  const add = (line, rule, message) => {
    if (!only || only.has(line)) findings.push({ file, line, rule, message });
  };
  const lines = text.split(/\r?\n/);
  const isJsonFile = /\.json$/i.test(file);
  if (isJsonFile) return findings;

  let fence = null;
  let fenceStart = 0;
  let fenceLang = '';
  let fenceBody = [];
  let tableHeaderCells = null;

  for (let i = 0; i < lines.length; i++) {
    const n = i + 1;
    const line = lines[i];
    const fm = line.match(/^\s*(```+|~~~+)\s*([^\s`]*)/);
    if (fm && (!fence || line.trim().startsWith(fence))) {
      if (!fence) {
        fence = fm[1];
        fenceStart = n;
        fenceLang = fm[2].toLowerCase();
        fenceBody = [];
        if (!fenceLang) add(n, 'fence-language', 'Fenced code block has no language tag (MD040).');
      } else {
        if (fenceLang === 'json') {
          const body = fenceBody.join('\n');
          const looksElided = /\.\.\.|…|\/\/|\/\*|<[^>]+>/.test(body);
          if (!looksElided) {
            try { JSON.parse(body); } catch (e) { add(fenceStart, 'json-invalid', `JSON example does not parse: ${e.message.split('\n')[0]}`); }
          }
        }
        fence = null;
      }
      continue;
    }
    if (fence) { fenceBody.push(line); continue; }

    if (isTableRow(line)) {
      const prev = lines[i - 1] ?? '';
      if (!isTableRow(prev)) {
        if (prev.trim() !== '' && i > 0) add(n, 'table-blank-line', 'Table is not preceded by a blank line (MD058).');
        tableHeaderCells = cellCount(line);
      } else if (!isDelimiter(line) && tableHeaderCells !== null) {
        const cells = cellCount(line);
        if (cells !== tableHeaderCells) {
          add(n, 'table-columns', `Row has ${cells} cells but the header has ${tableHeaderCells}; an unescaped "|" (often inside code like {0|1}) splits the cell.`);
        }
      }
      const next = lines[i + 1];
      if (next !== undefined && !isTableRow(next) && next.trim() !== '') {
        add(n, 'table-blank-line', 'Table is not followed by a blank line (MD058).');
      }
    } else {
      tableHeaderCells = null;
    }

    const prose = stripCodeSpans(line);

    for (const m of line.matchAll(/(?<!`)(`+)(?!`)(.+?)(?<!`)\1(?!`)/g)) {
      const body = m[2];
      if (body.trim() !== '' && body.startsWith(' ') !== body.endsWith(' ')) {
        add(n, 'code-span-space', `Code span \`${body}\` has a space at one end only (MD038).`);
      }
    }

    for (const [wrong, right] of Object.entries(PRODUCT_NAMES)) {
      const re = new RegExp(`(?<![\\w./-])${wrong}(?![\\w-])`, 'g');
      if (re.test(prose)) add(n, 'product-name', `"${wrong}" should be "${right}".`);
    }

    if (/(?<![\w/])[A-Za-z]:[\\/](?:Users|src|repos|code|dev|work|projects)\b/i.test(line) || /file:\/\//i.test(line)) {
      add(n, 'local-path', 'Machine-local path; it will not resolve for other readers or on GitHub.');
    }

    for (const m of prose.matchAll(/(!?)\[([^\]]*)\]\(([^)]*)\)/g)) {
      const target = m[3].trim().replace(/\s+"[^"]*"$/, '');
      if (target === '' || target === '#') { add(n, 'link-empty', `Link "${m[2]}" has an empty target.`); continue; }
      if (/^[a-z][a-z0-9+.-]*:/i.test(target) && !/^[A-Za-z]:[\\/]/.test(target)) continue;
      if (/^[A-Za-z]:[\\/]/.test(target)) continue;
      const [pathPart, anchor] = target.split('#');
      let targetFile = file;
      if (pathPart) {
        const decoded = decodeURIComponent(pathPart);
        const abs = resolve(dirname(resolve(repoRoot ?? '.', file)), decoded);
        if (repoRoot && relative(repoRoot, abs).startsWith('..')) {
          add(n, 'link-outside-repo', `Link "${target}" points outside the repository; it will not resolve on GitHub.`);
          continue;
        }
        if (!existsSync(abs)) { add(n, 'link-missing', `Link target "${pathPart}" does not exist.`); continue; }
        if (statSync(abs).isDirectory()) continue;
        targetFile = relative(repoRoot ?? '.', abs);
      }
      if (anchor && /\.mdx?$/i.test(targetFile)) {
        const src = targetFile === file ? text : readFileSync(resolve(repoRoot ?? '.', targetFile), 'utf8');
        const anchors = collectAnchors(src);
        const a = decodeURIComponent(anchor).toLowerCase();
        if (!anchors.has(a)) add(n, 'anchor-missing', `Anchor "#${anchor}" does not match any heading in ${targetFile === file ? 'this file' : targetFile}.`);
      }
    }
  }
  return findings;
}

function changedLines(repo, base, head, file) {
  const out = execFileSync('git', ['-C', repo, 'diff', '-U0', `${base}..${head}`, '--', file], { encoding: 'utf8', maxBuffer: 256 * 1024 * 1024 });
  const set = new Set();
  for (const m of out.matchAll(/^@@ -\d+(?:,\d+)? \+(\d+)(?:,(\d+))? @@/gm)) {
    const start = Number(m[1]);
    const count = m[2] === undefined ? 1 : Number(m[2]);
    for (let k = 0; k < count; k++) set.add(start + k);
  }
  return set;
}

function inboundBrokenAnchors(repo, changed, findingsOut) {
  const all = execFileSync('git', ['-C', repo, 'ls-files', '*.md', '*.mdx'], { encoding: 'utf8' }).split('\n').filter(Boolean);
  const changedSet = new Set(changed);
  const anchorCache = new Map();
  for (const f of all) {
    if (changedSet.has(f)) continue;
    const text = readFileSync(join(repo, f), 'utf8');
    const lines = text.split(/\r?\n/);
    lines.forEach((line, i) => {
      for (const m of stripCodeSpans(line).matchAll(/\[[^\]]*\]\(([^)#\s]+\.mdx?)#([^)\s]+)\)/g)) {
        const abs = resolve(dirname(join(repo, f)), decodeURIComponent(m[1]));
        const rel = relative(repo, abs).replace(/\\/g, '/');
        if (!changedSet.has(rel) || !existsSync(abs)) continue;
        if (!anchorCache.has(rel)) anchorCache.set(rel, collectAnchors(readFileSync(abs, 'utf8')));
        if (!anchorCache.get(rel).has(decodeURIComponent(m[2]).toLowerCase())) {
          findingsOut.push({ file: f, line: i + 1, rule: 'anchor-broken-by-pr', message: `Unchanged file links to "#${m[2]}" in ${rel}, which this PR no longer has.` });
        }
      }
    });
  }
}

function main(argv) {
  const args = { repo: '.', base: 'origin/main', head: 'HEAD', all: false, json: false };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--repo') args.repo = argv[++i];
    else if (a === '--base') args.base = argv[++i];
    else if (a === '--head') args.head = argv[++i];
    else if (a === '--all-lines') args.all = true;
    else if (a === '--json') args.json = true;
    else { console.error(`Unknown argument ${a}`); process.exit(2); }
  }
  const repo = resolve(args.repo);
  const base = execFileSync('git', ['-C', repo, 'merge-base', args.base, args.head], { encoding: 'utf8' }).trim();
  const files = execFileSync('git', ['-C', repo, 'diff', '--name-only', '--diff-filter=AMR', `${base}..${args.head}`], { encoding: 'utf8' })
    .split('\n').filter((f) => /\.mdx?$/i.test(f));
  const findings = [];
  for (const file of files) {
    const text = execFileSync('git', ['-C', repo, 'show', `${args.head}:${file}`], { encoding: 'utf8', maxBuffer: 256 * 1024 * 1024 });
    const lines = args.all ? null : changedLines(repo, base, args.head, file);
    findings.push(...checkText(text, { file, repoRoot: repo, lines }));
  }
  inboundBrokenAnchors(repo, files, findings);
  if (args.json) {
    console.log(JSON.stringify({ base, head: args.head, files: files.length, findings }, null, 2));
  } else {
    for (const f of findings) console.log(`${f.file}:${f.line}\t${f.rule}\t${f.message}`);
    console.log(`${findings.length} finding(s) in ${files.length} changed markdown file(s).`);
  }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) main(process.argv.slice(2));
