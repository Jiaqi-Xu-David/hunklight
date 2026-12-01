import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { parseDiff, decodePath, splitLines, classify, safeJSON, reviewMarkdown, MAX_BYTES } from '../src/core.mjs';

const patch = (body, header = '@@ -1 +1 @@', path = 'file.txt') => `diff --git a/${path} b/${path}\n--- a/${path}\n+++ b/${path}\n${header}\n${body}`;

test('sample statistics and exact line numbering', async () => {
  const result = parseDiff(await readFile(new URL('../examples/demo.diff', import.meta.url), 'utf8'));
  assert.equal(result.files.length, 6);
  assert.deepEqual(result.warnings, []);
  const session = result.files[0];
  assert.equal(session.path, 'src/auth/session.ts');
  assert.equal(session.additions, 12); assert.equal(session.deletions, 2);
  assert.equal(session.hunks[0].lines[0].old, 1);
  const line = session.hunks[0].lines.find(line => line.text.includes('randomBytes'));
  assert.equal(line.new, 3); assert.equal(line.old, null);
  assert.equal(result.files.at(-1).status, 'renamed');
});

test('omitted hunk counts mean one', () => {
  const result = parseDiff(patch('-before\n+after\n', '@@ -7 +9 @@'));
  assert.deepEqual(result.files[0].hunks[0].lines, [
    { type: 'delete', text: 'before', old: 7, new: null },
    { type: 'add', text: 'after', old: null, new: 9 }
  ]);
  assert.equal(result.warnings.length, 0);
});

test('source lines beginning --- and +++ stay inside the hunk', () => {
  const result = parseDiff(patch('--- a/fake\n+++ b/fake\n'));
  assert.equal(result.fileCount, 1);
  assert.equal(result.files[0].hunks[0].lines[0].text, '-- a/fake');
  assert.equal(result.files[0].hunks[0].lines[1].text, '++ b/fake');
});

test('added and deleted files with zero-length hunk sides', () => {
  const add = 'diff --git a/new.js b/new.js\nnew file mode 100644\n--- /dev/null\n+++ b/new.js\n@@ -0,0 +1,2 @@\n+a\n+b\n';
  const del = 'diff --git a/old.js b/old.js\ndeleted file mode 100644\n--- a/old.js\n+++ /dev/null\n@@ -1,2 +0,0 @@\n-a\n-b\n';
  const result = parseDiff(add + del);
  assert.deepEqual(result.files.map(file => file.status), ['added', 'deleted']);
  assert.deepEqual(result.files.map(file => file.path), ['new.js', 'old.js']);
  assert.equal(result.additions, 2); assert.equal(result.deletions, 2);
  assert.equal(result.warnings.length, 0);
});

test('plain unified diffs preserve real a/ and b/ directory names', () => {
  const result = parseDiff('--- a/old.txt\t2026-01-01\n+++ b/new.txt\t2026-01-02\n@@ -1 +1 @@\n-old\n+new\n--- second.txt\n+++ second.txt\n@@ -1 +1 @@\n-x\n+y\n');
  assert.equal(result.files[0].oldPath, 'a/old.txt');
  assert.equal(result.files[0].path, 'b/new.txt');
  assert.equal(result.fileCount, 2);
});

test('decode Git octal-escaped UTF-8 and control characters', () => {
  assert.equal(decodePath('"\\344\\275\\240\\345\\245\\275.txt"'), '你好.txt');
  assert.equal(decodePath('"folder\\tname\\nfile\\\\name\\\".txt"'), 'folder\tname\nfile\\name".txt');
  const result = parseDiff('diff --git "a/\\344\\275\\240.txt" "b/\\344\\275\\240.txt"\n--- "a/\\344\\275\\240.txt"\n+++ "b/\\344\\275\\240.txt"\n@@ -1 +1 @@\n-a\n+b\n');
  assert.equal(result.files[0].path, '你.txt');
});

test('paths with spaces and renamed files', () => {
  const result = parseDiff('diff --git a/old folder/name.txt b/new folder/name.txt\nsimilarity index 100%\nrename from old folder/name.txt\nrename to new folder/name.txt\n');
  assert.equal(result.files[0].path, 'new folder/name.txt');
  assert.equal(result.files[0].oldPath, 'old folder/name.txt');
  assert.equal(result.files[0].status, 'renamed');
});

test('copy and mode-only changes', () => {
  const copy = parseDiff('diff --git a/a b/b\nsimilarity index 100%\ncopy from a\ncopy to b\n').files[0];
  assert.equal(copy.status, 'copied'); assert.equal(copy.path, 'b');
  const mode = parseDiff('diff --git a/run.sh b/run.sh\nold mode 100644\nnew mode 100755\n').files[0];
  assert.equal(mode.hunks.length, 0); assert.equal(mode.metadata.length, 2);
});

test('binary patch contents are not mistaken for text hunks', () => {
  for (const body of ['Binary files a/a.png and b/a.png differ', 'GIT binary patch\nliteral 4\nLc$@<O00001']) {
    const result = parseDiff(`diff --git a/a.png b/a.png\n${body}\n`);
    assert.equal(result.binaryCount, 1); assert.equal(result.hunks, 0);
  }
});

test('no-newline marker is metadata, including between deletion and addition', () => {
  const result = parseDiff(patch('-old\n\\ No newline at end of file\n+new\n\\ No newline at end of file\n'));
  assert.equal(result.additions, 1); assert.equal(result.deletions, 1);
  assert.equal(result.files[0].hunks[0].lines.filter(line => line.type === 'meta').length, 2);
  assert.equal(result.warnings.length, 0);
});

test('ANSI color codes and CRLF input are normalized', () => {
  const text = patch('\x1b[31m-old\x1b[m\n\x1b[32m+new\x1b[m\n').replace(/\n/g, '\r\n');
  const result = parseDiff(text);
  assert.equal(result.files[0].hunks[0].lines[0].text, 'old');
  assert.equal(result.warnings.length, 0);
});

test('truncated hunks produce visible warnings', () => {
  const result = parseDiff(patch('-a\n+b\n', '@@ -1,3 +1,3 @@'));
  assert.equal(result.warnings.length, 1); assert.match(result.warnings[0], /Incomplete/);
});

test('truncation in an earlier file is not lost', () => {
  const result = parseDiff(patch('-a\n+b\n', '@@ -1,3 +1,3 @@') + patch('-x\n+y\n', '@@ -1 +1 @@', 'second'));
  assert.equal(result.fileCount, 2); assert.equal(result.warnings.length, 1);
});

test('reject combined merge diffs rather than showing misleading partial results', () => {
  for (const text of ['diff --cc test\n', 'diff --combined test\n', patch('@@@ -1,2 -1,2 +1,2 @@@\n')]) assert.throws(() => parseDiff(text), /Combined merge/);
});

test('empty input is empty, arbitrary input is rejected', () => {
  assert.equal(parseDiff(' \n').fileCount, 0);
  assert.throws(() => parseDiff('hello world'), /No unified diff/);
  assert.throws(() => parseDiff(null), TypeError);
});

test('limit oversized input, too many lines and unsafe line numbers', () => {
  assert.throws(() => parseDiff('x'.repeat(MAX_BYTES + 1)), /8 MiB/);
  assert.throws(() => parseDiff('\n'.repeat(120001)), /120,000/);
  assert.throws(() => parseDiff(patch('-a\n+b\n', '@@ -999999999999999999999 +1 @@')), /integer range/);
});

test('split view pairs change blocks and pads unequal lengths', () => {
  const result = parseDiff(patch('-a\n-b\n+c\n d\n', '@@ -1,3 +1,2 @@'));
  const rows = splitLines(result.files[0].hunks[0].lines);
  assert.equal(rows.length, 3); assert.equal(rows[0].right.text, 'c');
  assert.equal(rows[1].right, null); assert.equal(rows[2].left.text, 'd');
});

test('classification is path based and reports generated, tests and review cues', () => {
  assert.deepEqual(classify('package-lock.json'), ['generated']);
  assert.ok(classify('src/auth/session.test.ts').includes('tests'));
  assert.ok(classify('src/auth/session.test.ts').includes('security'));
  assert.ok(classify('.github/workflows/ci.yml').includes('infrastructure'));
  assert.deepEqual(classify('src/main.ts'), []);
});

test('serialized input cannot close script elements', () => {
  const payload = { diff: '</script><img src=x onerror=alert(1)>', notes: '\u2028\u2029', title: '__SCRIPT__' };
  const safe = safeJSON(payload);
  assert.equal(safe.includes('<'), false);
  assert.deepEqual(JSON.parse(safe), payload);
});

test('Markdown exports checkboxes and reviewer notes without claiming verification', () => {
  const result = parseDiff(patch('-old\n+new\n'));
  const md = reviewMarkdown(result, { reviewed: { f0: true }, notes: { f0: 'Check the timeout.\nAdd a regression test.' } });
  assert.match(md, /\[x\] file.txt/); assert.match(md, /> Check the timeout/);
  assert.match(md, /not an automated correctness assessment/);
});
