import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { parseDiff, escapeHTML, safeJSON } from './core.mjs';

/** Generate a single HTML document with no external assets or runtime requests. */
export async function createReport(diff, options = {}) {
  parseDiff(diff);
  const read = name => readFile(new URL(name, import.meta.url), 'utf8');
  const [template, style, core, app, demo] = await Promise.all([
    read('template.html'), read('style.css'), read('core.mjs'), read('app.js'),
    read('../examples/demo.diff')
  ]);
  const script = `${core.replace(/^export /gm, '')}\n${app}`;
  const hash = createHash('sha256').update(script).digest('base64');
  const csp = `default-src 'none'; script-src 'sha256-${hash}'; style-src 'unsafe-inline'; img-src data:; connect-src 'none'; font-src 'none'; base-uri 'none'; form-action 'none'; object-src 'none'`;
  const replacements = { __CSP__: csp, __TITLE__: escapeHTML(options.title || 'Untitled review'), __STYLE__: style,
    __PAYLOAD__: safeJSON({ diff, demo, title: options.title || 'Untitled review', sample: !!options.sample,
      notes: options.notes || {}, reviewed: options.reviewed || {} }), __SCRIPT__: script };
  return template.replace(/__CSP__|__TITLE__|__STYLE__|__PAYLOAD__|__SCRIPT__/g, key => replacements[key]);
}
