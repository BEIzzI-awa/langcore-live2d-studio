#!/usr/bin/env node
// Self-review a branch before pushing it or marking its PR "Ready for review".
//
//   npm run review:self
//   npm run review:self -- --base upstream/main --body pr-body.md
//
// It reads what is committed (HEAD), not the working tree, because that is
// what reviewers and CI see. Checks:
//   1. commits and changed files against the base branch
//   2. relative links and images in changed Markdown files resolve in HEAD
//   3. with --body: the description links an Issue (or says "No-Issue: docs"),
//      and paths it names exist in HEAD (a warning: examples are fine)
// Exit code 1 means something must be fixed before pushing.
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';

const args = process.argv.slice(2);
const option = (name) => {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : undefined;
};
const git = (...a) => execFileSync('git', a, { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 }).trim();
const lines = (s) => s.split('\n').filter(Boolean);
const REPO_URL = 'https://github.com/Misakago/langcore-live2d-studio/';

function pickBase() {
  const explicit = option('--base');
  if (explicit) return explicit;
  for (const ref of ['upstream/main', 'origin/main', 'main']) {
    try {
      git('rev-parse', '--verify', '--quiet', `${ref}^{commit}`);
      return ref;
    } catch {
      // try the next candidate
    }
  }
  throw new Error('No base branch found. Pass --base <ref>.');
}

const base = pickBase();
const mergeBase = git('merge-base', base, 'HEAD');
const commits = lines(git('log', '--reverse', '--format=%h %s', `${mergeBase}..HEAD`));
const changes = lines(git('diff', '--name-status', '-M', mergeBase, 'HEAD')).map((l) => {
  const parts = l.split('\t');
  return { status: parts[0], file: parts[parts.length - 1] };
});
const headFiles = new Set(lines(git('ls-tree', '-r', '--name-only', 'HEAD')));
const headDirs = new Set();
for (const f of headFiles) {
  for (let d = path.posix.dirname(f); d !== '.'; d = path.posix.dirname(d)) headDirs.add(d);
}
const existsInHead = (p) => p === '' || headFiles.has(p) || headDirs.has(p);

const problems = [];

// 1. Commits and files
console.log(`Base: ${base} (${mergeBase.slice(0, 7)})`);
console.log(`\nCommits (${commits.length}):`);
for (const c of commits) console.log(`  ${c}`);
console.log(`\nFiles (${changes.length}):`);
for (const c of changes) console.log(`  ${c.status.padEnd(4)} ${c.file}`);
if (commits.length === 0) problems.push('No commits ahead of the base branch.');

const dirty = lines(git('status', '--porcelain', '--untracked-files=no'));
if (dirty.length) {
  console.log(`\nNote: ${dirty.length} uncommitted change(s) are NOT part of this review or the PR.`);
}

// 2. Markdown links in changed files
function stripCode(md) {
  return md.replace(/```[\s\S]*?```/g, '').replace(/`[^`\n]*`/g, '');
}

function linkTargets(md) {
  const out = [];
  const text = stripCode(md);
  for (const m of text.matchAll(/!?\[[^\]]*\]\(\s*<?([^)\s>]+)>?(?:\s+["'][^"']*["'])?\s*\)/g)) out.push(m[1]);
  for (const m of text.matchAll(/<(?:img|a|source|video)\b[^>]*?\s(?:src|href)=["']([^"']+)["']/gi)) out.push(m[1]);
  for (const m of text.matchAll(/^\s*\[[^\]]+\]:\s*(\S+)/gm)) out.push(m[1]);
  return out;
}

function resolveTarget(fromFile, raw) {
  let target = raw;
  if (target.startsWith(REPO_URL)) {
    const rest = target.slice(REPO_URL.length);
    const m = rest.match(/^(?:blob|tree|raw)\/main\/(.*)$/);
    if (!m) return null; // issues, discussions, actions … not files
    target = '/' + m[1];
  } else if (/^[a-z][a-z0-9+.-]*:/i.test(target) || target.startsWith('//') || target.startsWith('#')) {
    return null; // external URL, mailto:, in-page anchor
  }
  target = target.split('#')[0].split('?')[0];
  if (!target) return null;
  try {
    target = decodeURIComponent(target);
  } catch {
    // keep it as written
  }
  const joined = target.startsWith('/')
    ? target.slice(1)
    : path.posix.join(path.posix.dirname(fromFile), target);
  return path.posix.normalize(joined).replace(/\/$/, '');
}

const markdown = changes.filter((c) => !c.status.startsWith('D') && /\.md$/i.test(c.file));
let linkCount = 0;
const broken = [];
for (const { file } of markdown) {
  const body = git('show', `HEAD:${file}`);
  for (const raw of linkTargets(body)) {
    const resolved = resolveTarget(file, raw);
    if (resolved === null) continue;
    linkCount += 1;
    if (resolved.startsWith('..') || !existsInHead(resolved)) broken.push(`${file}: ${raw}`);
  }
}
console.log(`\nMarkdown links: ${linkCount} checked in ${markdown.length} changed file(s), ${broken.length} broken`);
for (const b of broken) console.log(`  BROKEN ${b}`);
if (broken.length) problems.push(`${broken.length} broken Markdown link(s).`);

// 3. PR description
const bodyPath = option('--body');
if (bodyPath) {
  if (!existsSync(bodyPath)) {
    problems.push(`--body file not found: ${bodyPath}`);
  } else {
    const body = readFileSync(bodyPath, 'utf8');
    const hasIssue = /\b(?:close[sd]?|fix(?:e[sd])?|resolve[sd]?)\s*:?\s+#\d+/i.test(body);
    const docsExempt = /^\s*No-Issue:\s*docs\b/im.test(body);
    if (!hasIssue && !docsExempt) problems.push('Description has neither "Fixes #N" nor "No-Issue: docs".');

    const deleted = new Set(changes.filter((c) => c.status.startsWith('D')).map((c) => c.file));
    const remotes = new Set(lines(git('remote')));
    const mentioned = new Set();
    for (const m of body.matchAll(/`([^`\s]+)`/g)) {
      const p = m[1].replace(/^\.\//, '').replace(/\/$/, '');
      if (p.includes('..') || remotes.has(p.split('/')[0]) || /^[\w-]+\.[a-z]{2,}\//i.test(p)) continue; // ranges, git refs, hosts
      if (/^[\w.@-]+(?:\/[\w.@-]+)+$/.test(p) || /^[\w.@-]+\.(?:md|mjs|js|ts|tsx|json|yml|yaml|css|html|png|jpg|webp)$/i.test(p)) {
        mentioned.add(p);
      }
    }
    const found = (p) =>
      existsInHead(p) || deleted.has(p) || (!p.includes('/') && [...headFiles].some((f) => f.endsWith('/' + p)));
    const missing = [...mentioned].filter((p) => !found(p));
    console.log(`\nDescription: ${mentioned.size} path(s) named, ${missing.length} not found in HEAD`);
    for (const p of missing) console.log(`  NOT FOUND ${p}  (fine if it is an example; otherwise fix the description)`);
  }
} else {
  console.log('\nDescription: not checked (pass --body <file> to check it).');
}

console.log(`
Check by hand before "Ready for review":
  [ ] Every commit you plan to push is above; this is the final version
  [ ] The description matches the files above: names, counts, numbers
  [ ] Docs: every number and count in the changed text is checked against the source
  [ ] Code: npm run check:packs, npm run test:pet, npm run build pass`);

if (problems.length) {
  console.error(`\nSelf-review found ${problems.length} problem(s):`);
  for (const p of problems) console.error(`  - ${p}`);
  process.exit(1);
}
console.log('\nSelf-review: automatic checks passed.');
