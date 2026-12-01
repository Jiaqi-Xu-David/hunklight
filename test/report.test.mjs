import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { createReport } from '../src/report.mjs';
import { Script } from 'node:vm';

const diff = 'diff --git a/test.js b/test.js\n--- a/test.js\n+++ b/test.js\n@@ -1 +1 @@\n-old\n+</script><script>alert("test")</script>\n';

test('single-file report safely embeds hostile source, notes and title', async () => {
  const html = await createReport(diff, { title: '<title>&" __SCRIPT__', notes: { f0: '</script><svg onload=alert(1)>' } });
  assert.equal((html.match(/<script(?:>| )/g) || []).length, 2);
  assert.equal((html.match(/<\/script>/g) || []).length, 2);
  const payload = JSON.parse(html.match(/<script id="payload" type="application\/json">([\s\S]*?)<\/script>/)[1]);
  assert.equal(payload.diff, diff); assert.equal(payload.notes.f0, '</script><svg onload=alert(1)>');
  assert.match(html, /&lt;title&gt;&amp;&quot; __SCRIPT__/);
  assert.doesNotMatch(html, /<script[^>]+src=|<link[^>]+stylesheet/);
});

test('CSP hash exactly matches the executable bundle and bundle compiles', async () => {
  const html = await createReport(diff);
  const script = html.match(/<script>([\s\S]*?)<\/script>/)[1];
  const hash = createHash('sha256').update(script).digest('base64');
  assert.ok(html.includes(`script-src 'sha256-${hash}'`));
  assert.ok(html.includes("connect-src 'none'"));
  assert.doesNotThrow(() => new Script(script));
});
