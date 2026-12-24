#!/usr/bin/env node
/**
 * verify-deploy.mjs — build a commit exactly the way Vercel will, before it is
 * pushed. Run: npm run verify-deploy [-- <git ref>]   (default: HEAD)
 *
 * Vercel builds every pushed commit, on every branch, and emails a failure.
 * A build that passes in the working folder can still fail there, because
 * the working folder hides three things:
 *   1. files that exist here but were never committed (new scripts, images);
 *   2. dependencies that only happen to be installed here;
 *   3. capital letters: Windows treats Foo.webp and foo.webp as the same
 *      file, Vercel's Linux machines don't.
 *
 * So this checks out the commit into a fresh temporary folder (a git
 * worktree), runs vercel.json's own installCommand and buildCommand there,
 * then checks that every file the built site links to exists with exactly
 * that capitalisation. Exit code 0 means the commit is safe to push.
 */
import { execSync } from 'node:child_process';
import { readFileSync, readdirSync, statSync, mkdtempSync, rmSync, existsSync, chmodSync, lstatSync, mkdirSync, writeFileSync } from 'node:fs';
import { join, relative, extname } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('../../', import.meta.url));
const ref = process.argv[2] || 'HEAD';
const sh = (cmd, cwd = ROOT, inherit = false) =>
  execSync(cmd, { cwd, stdio: inherit ? 'inherit' : ['ignore', 'pipe', 'pipe'], env: { ...process.env, CI: '1' } })?.toString() ?? '';

const vercel = JSON.parse(readFileSync(join(ROOT, 'vercel.json'), 'utf8'));
const install = vercel.installCommand || 'npm install';
const build = vercel.buildCommand || 'npm run build';
const outDir = vercel.outputDirectory || 'out';

const sha = sh(`git rev-parse --short ${ref}`).trim();
if (ref === 'HEAD') {
  const dirty = sh('git status --porcelain').split('\n').filter(Boolean)
    .filter((l) => !/tests\/screenshots\//.test(l));
  if (dirty.length) {
    console.warn(`verify-deploy: ${dirty.length} uncommitted change(s) are NOT part of this check (it builds ${sha} as committed):`);
    for (const l of dirty.slice(0, 12)) console.warn('  ' + l);
  }
}

// Delete a folder even when its files are read-only (OneDrive marks them so).
function forceRemove(p) {
  try {
    (function unlock(q) {
      try { chmodSync(q, 0o777); } catch {}
      if (lstatSync(q).isDirectory()) for (const n of readdirSync(q)) unlock(join(q, n));
    })(p);
  } catch {}
  try { rmSync(p, { recursive: true, force: true }); } catch (e) { console.warn(`verify-deploy: could not remove ${p}: ${e.code || e.message}`); }
}

const dir = mkdtempSync(join(tmpdir(), 'lexicon-deploy-'));
let ok = false;
try {
  console.log(`verify-deploy: building ${sha} in a fresh checkout (${dir})`);
  sh(`git worktree add --detach "${dir}" ${sha}`);
  console.log(`\n$ ${install}`);
  sh(install, dir, true);
  console.log(`\n$ ${build}`);
  sh(build, dir, true);

  // ── capitalisation check on the built site ──
  const out = join(dir, outDir);
  const files = new Set();
  const lower = new Map();
  (function walk(d) {
    for (const n of readdirSync(d)) {
      const p = join(d, n);
      if (statSync(p).isDirectory()) walk(p);
      else {
        const r = '/' + relative(out, p).split('\\').join('/');
        files.add(r);
        lower.set(r.toLowerCase(), r);
      }
    }
  })(out);
  const REF = /\/(?:public|js|data)\/[A-Za-z0-9_.\-/]+?\.(?:webp|jpe?g|png|gif|svg|avif|js|json|css|woff2?)\b/g;
  const caseErrors = new Set();
  let missing = 0;
  for (const f of files) {
    if (!['.html', '.js', '.json', '.css'].includes(extname(f))) continue;
    const text = readFileSync(join(out, f), 'utf8');
    for (const m of text.matchAll(REF)) {
      const p = m[0];
      if (files.has(p)) continue;
      const near = lower.get(p.toLowerCase());
      if (near) caseErrors.add(`${p} (file is ${near}) — in ${f}`);
      else missing++;
    }
  }
  if (caseErrors.size) {
    console.error(`\nverify-deploy FAILED: ${caseErrors.size} link(s) differ from the file name only in capital letters.`);
    console.error('These work on Windows and break on Vercel:');
    for (const e of [...caseErrors].slice(0, 20)) console.error('  ' + e);
  } else {
    ok = true;
    // Record the pass so .githooks/pre-push doesn't build this commit again.
    try {
      const full = sh(`git rev-parse ${sha}`).trim();
      const marks = join(sh('git rev-parse --path-format=absolute --git-common-dir').trim(), 'lexicon-verified');
      mkdirSync(marks, { recursive: true });
      writeFileSync(join(marks, full), '');
    } catch {}
    console.log(`\nverify-deploy ok: ${sha} installs and builds as on Vercel; ${files.size} files, no capitalisation mismatches` +
      (missing ? ` (${missing} literal paths not found as files: usually built at runtime, e.g. thumbnails)` : ''));
  }
} catch (e) {
  console.error(`\nverify-deploy FAILED: ${(e.message || String(e)).split('\n')[0]}`);
} finally {
  try { sh(`git worktree remove --force "${dir}"`); } catch { forceRemove(dir); }
  // git's own record of the worktree: inside OneDrive its files are marked
  // read-only, and git can fail to delete them ("Permission denied").
  const record = join(ROOT, '.git', 'worktrees', dir.split(/[\\/]/).pop());
  if (existsSync(record)) forceRemove(record);
  try { sh('git worktree prune'); } catch {}
}
process.exit(ok ? 0 : 1);
