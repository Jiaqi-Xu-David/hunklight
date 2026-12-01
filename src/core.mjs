/** Pure, dependency-free unified diff parser. Does not read files or execute code. */
export const MAX_BYTES = 8 * 1024 * 1024;
export const MAX_LINES = 120000;

export function decodePath(value) {
  const raw = value.trim();
  if (!raw.startsWith('"')) return raw;
  const match = raw.match(/^"((?:\\.|[^"\\])*)"/);
  if (!match) return raw;
  const bytes = [];
  const encoder = new TextEncoder();
  const escapes = { t: 9, n: 10, r: 13, b: 8, f: 12, v: 11, a: 7, '\\': 92, '"': 34 };
  for (let i = 0; i < match[1].length;) {
    const text = match[1];
    if (text[i] === '\\') {
      const octal = text.slice(i + 1).match(/^[0-7]{1,3}/);
      if (octal) { bytes.push(parseInt(octal[0], 8)); i += 1 + octal[0].length; }
      else { bytes.push(escapes[text[i + 1]] ?? text.charCodeAt(i + 1)); i += 2; }
    } else {
      const char = String.fromCodePoint(text.codePointAt(i));
      bytes.push(...encoder.encode(char)); i += char.length;
    }
  }
  return new TextDecoder().decode(new Uint8Array(bytes));
}

function headerPath(raw, stripPrefix) {
  const path = decodePath(raw.startsWith('"') ? raw : raw.split('\t')[0]);
  return stripPrefix ? path.replace(/^[ab]\//, '') : path;
}

function gitPaths(line) {
  const raw = line.slice(11);
  const match = raw.match(/^("(?:\\.|[^"\\])*"|a\/.*?) ("(?:\\.|[^"\\])*"|b\/.*)$/);
  return match ? [headerPath(match[1], true), headerPath(match[2], true)] : ['unknown', 'unknown'];
}

export function classify(path) {
  const cues = [];
  if (/(^|\/)(package-lock\.json|yarn\.lock|pnpm-lock\.yaml|Cargo\.lock|poetry\.lock|uv\.lock|.*\.min\.[cm]?js)$|(^|\/)(dist|build|vendor|generated)\//i.test(path)) cues.push('generated');
  if (/(^|\/)(__tests__|tests?|specs?)(\/|\.)|[._-](test|spec)\./i.test(path)) cues.push('tests');
  if (/auth|permission|session|secret|credential|security|(^|\/)\.env/i.test(path)) cues.push('security');
  if (/migrat|schema|(^|\/)Dockerfile|(^|\/)\.github\/workflows|terraform|\.tf$/i.test(path)) cues.push('infrastructure');
  if (/\.(md|mdx|rst|txt)$|(^|\/)docs\//i.test(path)) cues.push('docs');
  return cues;
}

export function parseDiff(input) {
  if (typeof input !== 'string') throw new TypeError('Expected diff text.');
  if (new TextEncoder().encode(input).length > MAX_BYTES) throw new Error('Diff exceeds the 8 MiB limit. Export a smaller range or exclude generated files.');
  const text = input.replace(/\x1b\[[0-?]*[ -/]*[@-~]/g, '').replace(/\r\n/g, '\n');
  const lines = text.split('\n');
  if (lines.length > MAX_LINES) throw new Error('Diff exceeds the 120,000-line limit. Split it into smaller reviews.');
  const files = [];
  const warnings = [];
  let file = null, hunk = null, oldLine = 0, newLine = 0, oldLeft = 0, newLeft = 0;
  let isGit = false;
  const finishHunk = () => {
    if (hunk && (oldLeft !== 0 || newLeft !== 0)) warnings.push(`Incomplete hunk in ${file.path}: expected ${hunk.oldCount}/${hunk.newCount} old/new lines. Counts may be partial.`);
    hunk = null;
  };
  const startFile = (oldPath, newPath, git) => {
    finishHunk(); isGit = git;
    file = { id: `f${files.length}`, path: newPath === '/dev/null' ? oldPath : newPath, oldPath, newPath,
      status: 'modified', additions: 0, deletions: 0, hunks: [], metadata: [], binary: false, cues: [] };
    files.push(file);
  };
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    // Inside a hunk, +++/--- are source lines, not file headers.
    if (hunk && (oldLeft > 0 || newLeft > 0) && /^[ +\-]/.test(line)) {
      const type = line[0] === '+' ? 'add' : line[0] === '-' ? 'delete' : 'context';
      if ((type !== 'add' && oldLeft <= 0) || (type !== 'delete' && newLeft <= 0)) {
        finishHunk();
      } else {
        hunk.lines.push({ type, text: line.slice(1), old: type === 'add' ? null : oldLine++, new: type === 'delete' ? null : newLine++ });
        if (type !== 'add') oldLeft--;
        if (type !== 'delete') newLeft--;
        if (type === 'add') file.additions++;
        if (type === 'delete') file.deletions++;
        continue;
      }
    }
    if (line.startsWith('diff --cc ') || line.startsWith('diff --combined ') || line.startsWith('@@@ ')) {
      throw new Error('Combined merge diffs are not supported. Use git show --format= --diff-merges=first-parent, or git diff BASE HEAD.');
    }
    if (line.startsWith('diff --git ')) { startFile(...gitPaths(line), true); continue; }
    if (line.startsWith('--- ') && lines[i + 1]?.startsWith('+++ ')) {
      if (!file || !isGit || file.hunks.length) startFile(headerPath(line.slice(4), false), headerPath(lines[i + 1].slice(4), false), false);
      else {
        file.oldPath = headerPath(line.slice(4), true);
        file.newPath = headerPath(lines[i + 1].slice(4), true);
        file.path = file.newPath === '/dev/null' ? file.oldPath : file.newPath;
      }
      if (file.oldPath === '/dev/null') file.status = 'added';
      if (file.newPath === '/dev/null') file.status = 'deleted';
      i++; continue;
    }
    if (!file) continue;
    const match = line.match(/^@@ -(\d+)(?:,(\d+))? \+(\d+)(?:,(\d+))? @@(.*)$/);
    if (match) {
      finishHunk();
      [oldLine, oldLeft, newLine, newLeft] = [+match[1], +(match[2] ?? 1), +match[3], +(match[4] ?? 1)];
      if (![oldLine, oldLeft, newLine, newLeft].every(Number.isSafeInteger)) throw new Error('Hunk line numbers are outside the supported integer range.');
      hunk = { header: line, oldStart: oldLine, oldCount: oldLeft, newStart: newLine, newCount: newLeft, lines: [] };
      file.hunks.push(hunk); continue;
    }
    if (line.startsWith('\\ No newline at end of file')) {
      if (hunk) hunk.lines.push({ type: 'meta', text: line, old: null, new: null });
      continue;
    }
    if (line.startsWith('rename from ')) { file.oldPath = decodePath(line.slice(12)); file.status = 'renamed'; }
    if (line.startsWith('rename to ')) { file.path = file.newPath = decodePath(line.slice(10)); file.status = 'renamed'; }
    if (line.startsWith('copy from ')) { file.oldPath = decodePath(line.slice(10)); file.status = 'copied'; }
    if (line.startsWith('copy to ')) { file.path = file.newPath = decodePath(line.slice(8)); file.status = 'copied'; }
    if (line.startsWith('new file mode ')) file.status = 'added';
    if (line.startsWith('deleted file mode ')) file.status = 'deleted';
    if (line.startsWith('Binary files ') || line === 'GIT binary patch') file.binary = true;
    if (/^(index |old mode |new mode |new file mode |deleted file mode |similarity index |dissimilarity index |rename |copy |Binary files |GIT binary patch)/.test(line)) file.metadata.push(line);
  }
  finishHunk();
  for (const f of files) f.cues = classify(f.path);
  if (!files.length && text.trim()) throw new Error('No unified diff found. Use git diff --no-color or git show --format= --no-color.');
  return { files, warnings: [...new Set(warnings)], ...summarize(files) };
}

export function summarize(files) {
  return files.reduce((result, file) => ({
    fileCount: result.fileCount + 1, additions: result.additions + file.additions,
    deletions: result.deletions + file.deletions, hunks: result.hunks + file.hunks.length,
    binaryCount: result.binaryCount + Number(file.binary)
  }), { fileCount: 0, additions: 0, deletions: 0, hunks: 0, binaryCount: 0 });
}

export function escapeHTML(value) {
  return String(value).replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
}

export function safeJSON(value) {
  return JSON.stringify(value).replace(/</g, '\\u003c').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');
}

export function reviewMarkdown(parsed, state = {}) {
  const clean = value => String(value).replace(/[\r\n]/g, ' ').replace(/[\\`*_{}\[\]<>|]/g, '\\$&');
  const lines = [`# ${clean(state.title || 'Hunklight review')}`, '',
    `${parsed.fileCount} files · +${parsed.additions} / −${parsed.deletions} · ${parsed.hunks} hunks`, '',
    'Review status and notes are written by the reviewer, not an automated correctness assessment.', ''];
  for (const file of parsed.files) {
    lines.push(`## ${state.reviewed?.[file.id] ? '[x]' : '[ ]'} ${clean(file.path)}`, '',
      `${file.status} · +${file.additions} / −${file.deletions}${file.binary ? ' · binary content not rendered' : ''}`, '');
    const note = state.notes?.[file.id]?.trim();
    if (note) lines.push(...note.split('\n').map(line => `> ${line}`), '');
  }
  if (parsed.warnings.length) lines.push('## Parser warnings', '', ...parsed.warnings.map(x => `- ${clean(x)}`), '');
  return lines.join('\n');
}

/** Pair neighboring deletion/addition blocks for a split view. No semantic matching. */
export function splitLines(lines) {
  const rows = [];
  for (let i = 0; i < lines.length;) {
    if (lines[i].type === 'context' || lines[i].type === 'meta') {
      rows.push({ left: lines[i], right: lines[i] }); i++; continue;
    }
    const removed = [], added = [];
    while (i < lines.length && lines[i].type === 'delete') removed.push(lines[i++]);
    while (i < lines.length && lines[i].type === 'add') added.push(lines[i++]);
    for (let j = 0; j < Math.max(removed.length, added.length); j++) rows.push({ left: removed[j] || null, right: added[j] || null });
  }
  return rows;
}
