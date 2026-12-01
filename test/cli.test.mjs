import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, writeFileSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
const cli = fileURLToPath(new URL('../bin/hunklight.mjs', import.meta.url));
const run = (args, options = {}) => spawnSync(process.execPath, [cli, ...args], { encoding: 'utf8', ...options });
const diff = 'diff --git a/f b/f\n--- a/f\n+++ b/f\n@@ -1 +1 @@\n-before\n+after\n';

test('CLI demo JSON stays machine-readable on stdout', () => {
  const result = run(['--demo', '--format', 'json', '-o', '-']);
  assert.equal(result.status, 0); assert.equal(JSON.parse(result.stdout).fileCount, 6); assert.equal(result.stderr, '');
});
test('CLI stdin to HTML stdout', () => {
  const result = run(['-o', '-', '--title', 'Review test'], { input: diff });
  assert.equal(result.status, 0); assert.match(result.stdout, /<title>Review test · Hunklight<\/title>/);
});
test('CLI refuses overwrites and refuses replacing input even with force', () => {
  const dir = mkdtempSync(join(tmpdir(), 'hunklight-cli-'));
  try {
    const path = join(dir, 'changes.diff'); writeFileSync(path, diff);
    const same = run([path, '-o', path, '--force']); assert.equal(same.status, 1); assert.match(same.stderr, /must not replace/);
    const out = join(dir, 'review.html'); writeFileSync(out, 'keep');
    const existing = run([path, '-o', out]); assert.equal(existing.status, 1); assert.equal(readFileSync(out, 'utf8'), 'keep');
    const force = run([path, '-o', out, '--force']); assert.equal(force.status, 0); assert.match(readFileSync(out, 'utf8'), /<!doctype html>/);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
test('CLI gives actionable errors for invalid options, input and formats', () => {
  for (const args of [['--demo', '--format', 'xml'], ['--unknown'], ['--demo', 'a.diff'], ['--title'], ['a', 'b']]) assert.equal(run(args).status, 1);
  assert.match(run([], { input: '' }).stderr, /empty/);
  assert.match(run([], { input: 'not a diff' }).stderr, /No unified diff/);
});
test('CLI Markdown output and help', () => {
  assert.match(run(['--format', 'markdown', '-o', '-'], { input: diff }).stdout, /\[ \] f/);
  assert.match(run(['--help']).stdout, /No network requests/);
  assert.equal(run(['--version']).stdout.trim(), '0.1.0');
});
