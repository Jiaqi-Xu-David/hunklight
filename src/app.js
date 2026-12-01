/* Core functions are bundled above this file by report.mjs. No imports or network. */
(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const el = (tag, className, text) => {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  };
  const initial = JSON.parse($('payload').textContent);
  const shell = document.documentElement.cloneNode(true);
  const demo = initial.demo || initial.diff || '';
  let state = { title: initial.title || 'Untitled review', diff: initial.diff || '', reviewed: initial.reviewed || {}, notes: initial.notes || {}, sample: initial.sample ?? true };
  let parsed = parseDiff(state.diff), selected = parsed.files[0]?.id, visible = [], layout = 'unified', lineLimit = 1500, toastTimer, dragDepth = 0;
  let query = '', noteDirty = false;
  const selectedFile = () => parsed.files.find(file => file.id === selected);
  function toast(message) {
    clearTimeout(toastTimer); $('toast').textContent = message; $('toast').hidden = false;
    toastTimer = setTimeout(() => { $('toast').hidden = true; }, 4000);
  }
  function download(name, content, type) {
    const url = URL.createObjectURL(new Blob([content], { type }));
    const link = el('a'); link.href = url; link.download = name; document.body.append(link); link.click(); link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
  }
  function hasFeedback() { return Object.values(state.notes).some(note => note.trim()) || Object.values(state.reviewed).some(Boolean); }
  function load(text, title, sample = false) {
    try {
      const next = parseDiff(text);
      if (!next.files.length) throw new Error('This diff is empty. Paste or choose a diff containing changes.');
      if (hasFeedback() && !confirm('Replace this review? Save the HTML first if you want to keep its notes and progress.')) return false;
      state = { title: title.trim() || 'Untitled review', diff: text, notes: {}, reviewed: {}, sample };
      parsed = next; selected = next.files[0].id; lineLimit = 1500; noteDirty = false;
      query = ''; $('search').value = ''; $('unreviewed').checked = false;
      $('hide-generated').checked = false; $('sort').value = 'original';
      render(); $('import-dialog').close(); $('workspace').scrollIntoView({ behavior: 'instant', block: 'start' });
      toast(`Opened ${parsed.fileCount} changed files. Nothing uploaded.`); return true;
    } catch (error) { $('import-error').textContent = error.message; if (!$('import-dialog').open) $('import-dialog').showModal(); return false; }
  }
  function computeVisible() {
    visible = parsed.files.filter(file => {
      if ($('hide-generated').checked && file.cues.includes('generated')) return false;
      if ($('unreviewed').checked && state.reviewed[file.id]) return false;
      if (query && !file.path.toLowerCase().includes(query) && !file.oldPath.toLowerCase().includes(query) && !file.hunks.some(h => h.lines.some(line => line.text.toLowerCase().includes(query)))) return false;
      return true;
    });
    if ($('sort').value === 'churn') visible.sort((a, b) => b.additions + b.deletions - a.additions - a.deletions);
    if ($('sort').value === 'path') visible.sort((a, b) => a.path.localeCompare(b.path));
    if (!visible.some(file => file.id === selected)) { selected = visible[0]?.id; lineLimit = 1500; }
  }
  function select(id) { selected = id; lineLimit = 1500; renderNavigation(); renderFile(); }
  function renderNavigation() {
    $('file-list').replaceChildren(); $('change-map').replaceChildren();
    for (const file of visible) {
      const button = el('button', `file-item${state.reviewed[file.id] ? ' reviewed' : ''}`);
      button.setAttribute('aria-current', String(file.id === selected));
      button.setAttribute('aria-label', `${file.path}, ${file.status}, ${state.reviewed[file.id] ? 'reviewed' : 'unreviewed'}`);
      button.append(el('span', 'file-indicator', state.reviewed[file.id] ? '✓' : file.status === 'added' ? '+' : file.status === 'deleted' ? '−' : '·'));
      const description = el('span', 'file-description'); description.append(el('span', 'file-name', file.path));
      const summary = el('span', 'file-summary'); summary.append(el('span', 'added', `+${file.additions}`), el('span', 'deleted', `−${file.deletions}`));
      if (file.binary) summary.append(el('span', 'cue', 'binary'));
      for (const cue of file.cues.slice(0, 2)) { const badge = el('span', `cue ${cue}`, cue); badge.title = 'Path-based review cue, not a correctness or security assessment.'; summary.append(badge); }
      description.append(summary); button.append(description); button.onclick = () => select(file.id); $('file-list').append(button);
    }
    // Keep the map bounded for large patches; the sidebar always contains all matching files.
    for (const file of visible.slice(0, 60)) {
      const tile = el('button', 'map-tile'); const churn = file.additions + file.deletions;
      tile.style.flexGrow = Math.max(1, churn); tile.title = `${file.path}: +${file.additions} / −${file.deletions}`;
      tile.setAttribute('aria-label', `Open ${file.path}`); tile.setAttribute('aria-pressed', String(file.id === selected));
      tile.append(el('span', 'map-name', file.path.split('/').pop()), el('span', 'map-count', `+${file.additions}  −${file.deletions}${state.reviewed[file.id] ? '  ✓' : ''}`));
      const bar = el('span', 'churn-bar'), add = el('span', 'churn-add'), del = el('span', 'churn-delete');
      add.style.width = `${churn ? file.additions / churn * 100 : 0}%`; del.style.width = `${churn ? file.deletions / churn * 100 : 0}%`;
      bar.append(add, del); tile.append(bar); tile.onclick = () => select(file.id); $('change-map').append(tile);
    }
    if (visible.length > 60) $('change-map').append(el('p', 'empty', `First 60 of ${visible.length} files. Use the list to see all.`));
    if (!visible.length) { $('file-list').append(el('p', 'empty', 'No matching files. Try clearing the filters.')); $('change-map').append(el('p', 'empty', 'No matching files.')); }
    const reviewed = parsed.files.filter(file => state.reviewed[file.id]).length;
    const percent = parsed.fileCount ? Math.round(reviewed / parsed.fileCount * 100) : 0;
    $('progress-label').textContent = `${reviewed} / ${parsed.fileCount} reviewed`;
    $('progress-percent').textContent = `${percent}%`; $('progress').value = percent;
  }
  function highlight(node, text) {
    if (!query) { node.textContent = text; return; }
    const lower = text.toLowerCase(); let start = 0, index;
    while ((index = lower.indexOf(query, start)) >= 0) {
      node.append(document.createTextNode(text.slice(start, index)), el('mark', '', text.slice(index, index + query.length)));
      start = index + query.length;
    }
    node.append(document.createTextNode(text.slice(start)));
  }
  function codeCell(line, side) {
    const number = el('td', `line-number ${side === 'new' ? 'right-number' : ''}`, line?.[side] ?? '');
    const code = el('td', `code ${line?.type || ''}`); if (line) highlight(code, line.text);
    return [number, code];
  }
  function renderDiff(file) {
    const target = $('diff'); target.replaceChildren(); let rendered = 0, total = 0;
    for (const hunk of file.hunks) total += layout === 'split' ? splitLines(hunk.lines).length : hunk.lines.length;
    for (const hunk of file.hunks) {
      if (rendered >= lineLimit) break;
      target.append(el('div', 'hunk-header', hunk.header));
      const table = el('table', `code-table ${layout}`); table.setAttribute('aria-label', `Changes at old line ${hunk.oldStart}, new line ${hunk.newStart}`);
      const tbody = el('tbody'); table.append(tbody);
      const rows = layout === 'split' ? splitLines(hunk.lines) : hunk.lines;
      for (const row of rows) {
        if (rendered >= lineLimit) break;
        const tr = el('tr', layout === 'unified' ? row.type : '');
        if (layout === 'split') tr.append(...codeCell(row.left, 'old'), ...codeCell(row.right, 'new'));
        else {
          const code = el('td', 'code'); highlight(code, row.text);
          tr.append(el('td', 'line-number', row.old ?? ''), el('td', 'line-number', row.new ?? ''), el('td', 'sign', row.type === 'add' ? '+' : row.type === 'delete' ? '−' : ''), code);
        }
        tbody.append(tr); rendered++;
      }
      target.append(table);
    }
    if (rendered < total) {
      const more = el('button', 'load-more', `Showing ${rendered.toLocaleString()} of ${total.toLocaleString()} rows · Load 1,500 more`);
      more.onclick = () => { const top = target.scrollTop; lineLimit += 1500; renderDiff(file); target.scrollTop = top; };
      target.append(more);
    }
    if (!file.hunks.length) target.append(el('p', 'empty', file.binary ? 'Binary file changed. The patch contains no renderable text diff.' : 'Metadata-only change. There are no text hunks to display.'));
  }
  function renderFile() {
    const file = selectedFile();
    $('mark-reviewed').disabled = !file; $('note-panel').hidden = !file;
    $('file-title').textContent = file?.path || 'No file selected'; $('file-status').textContent = file?.status || 'empty';
    $('file-count').textContent = file ? `+${file.additions} / −${file.deletions}` : '';
    $('file-meta').textContent = file?.metadata.filter(line => !line.startsWith('index ')).join('\n') || '';
    if (!file) { $('diff').replaceChildren(el('p', 'empty', 'Choose a file or clear the search filters to continue.')); return; }
    $('mark-reviewed').textContent = state.reviewed[file.id] ? '✓ Reviewed' : 'Mark reviewed';
    $('mark-reviewed').setAttribute('aria-pressed', String(!!state.reviewed[file.id]));
    $('note').value = state.notes[file.id] || '';
    renderDiff(file); $('diff').scrollTop = 0;
  }
  function render() {
    document.title = `${state.title} · Hunklight`;
    $('review-title').textContent = state.title; $('source-label').textContent = state.sample ? 'SAMPLE REVIEW / TRY THE CONTROLS' : 'YOUR REVIEW / PROCESSED LOCALLY';
    $('stats').replaceChildren();
    for (const [value, label, style] of [[parsed.fileCount, 'files', ''], [parsed.additions, 'added', 'add'], [parsed.deletions, 'removed', 'delete'], [parsed.hunks, 'hunks', '']]) {
      const item = el('div', `stat ${style}`); item.append(el('strong', '', value), el('span', '', label)); $('stats').append(item);
    }
    $('warnings').hidden = !parsed.warnings.length; $('warnings').textContent = parsed.warnings.join('\n');
    computeVisible(); renderNavigation(); renderFile();
  }
  function refreshFilters() { computeVisible(); renderNavigation(); renderFile(); }
  $('open-import').onclick = () => { $('import-error').textContent = ''; $('import-dialog').showModal(); };
  $('help').onclick = () => $('help-dialog').showModal();
  document.querySelectorAll('.close-dialog').forEach(button => { button.onclick = () => button.closest('dialog').close(); });
  $('load-demo').onclick = () => load(demo, 'Session hardening & retry backoff', true);
  $('import-form').onsubmit = event => { event.preventDefault(); load($('paste').value, $('import-title').value); };
  async function readFile(file) {
    if (!file) return;
    if (file.size > MAX_BYTES) { $('import-error').textContent = 'File exceeds the 8 MiB limit.'; if (!$('import-dialog').open) $('import-dialog').showModal(); return; }
    try { load(await file.text(), file.name.replace(/\.(diff|patch|txt)$/i, '')); }
    catch { toast('Could not read this file. Try another local file.'); }
    $('file-input').value = '';
  }
  $('file-input').onchange = event => readFile(event.target.files[0]);
  let searchTimer;
  $('search').oninput = () => { clearTimeout(searchTimer); searchTimer = setTimeout(() => { query = $('search').value.toLowerCase(); lineLimit = 1500; refreshFilters(); }, 120); };
  for (const id of ['hide-generated', 'unreviewed', 'sort']) $(id).onchange = refreshFilters;
  $('mark-reviewed').onclick = () => {
    if (!selected) return;
    state.reviewed[selected] = !state.reviewed[selected]; noteDirty = true; refreshFilters();
  };
  $('note').oninput = () => { if (selected) { state.notes[selected] = $('note').value; noteDirty = true; } };
  for (const mode of ['unified', 'split']) $(mode).onclick = () => {
    layout = mode; lineLimit = 1500;
    $('unified').setAttribute('aria-pressed', String(mode === 'unified')); $('split').setAttribute('aria-pressed', String(mode === 'split'));
    renderFile();
  };
  $('wrap').onchange = () => $('diff').classList.toggle('wrap', $('wrap').checked);
  $('theme').onclick = () => {
    const light = document.documentElement.dataset.theme !== 'light'; document.documentElement.dataset.theme = light ? 'light' : 'dark';
    $('theme').textContent = light ? 'Dark mode' : 'Light mode';
  };
  $('export-notes').onclick = () => { download('hunklight-review.md', reviewMarkdown(parsed, state), 'text/markdown;charset=utf-8'); toast('Exported review notes.'); };
  $('export-html').onclick = () => {
    // Clone the original shell rather than keeping rendered source duplicated in the HTML.
    const page = shell.cloneNode(true);
    page.querySelector('#payload').textContent = safeJSON({ ...state, demo });
    for (const id of ['diff', 'file-list', 'change-map', 'stats', 'file-meta', 'warnings', 'file-title', 'review-title']) page.querySelector(`#${id}`).replaceChildren();
    page.querySelectorAll('dialog').forEach(dialog => dialog.removeAttribute('open'));
    for (const id of ['paste', 'note']) { page.querySelector(`#${id}`).value = ''; page.querySelector(`#${id}`).textContent = ''; }
    page.querySelector('#toast').hidden = true; page.querySelector('#drop-overlay').hidden = true;
    download('hunklight-review.html', '<!doctype html>\n' + page.outerHTML, 'text/html;charset=utf-8');
    noteDirty = false; toast('Saved your diff, notes and progress in one HTML file.');
  };
  document.addEventListener('keydown', event => {
    if (/INPUT|TEXTAREA|SELECT/.test(event.target.tagName) || event.target.isContentEditable || event.metaKey || event.ctrlKey || event.altKey || document.querySelector('dialog[open]')) return;
    const key = event.key.toLowerCase();
    if (key === '/') { event.preventDefault(); $('search').focus(); }
    if (key === '?') { event.preventDefault(); $('help-dialog').showModal(); }
    if (key === 'r') { event.preventDefault(); $('mark-reviewed').click(); }
    if ((key === 'j' || key === 'k') && visible.length) {
      event.preventDefault(); const index = visible.findIndex(file => file.id === selected);
      select(visible[(index + (key === 'j' ? 1 : -1) + visible.length) % visible.length].id);
      document.querySelector('.file-item[aria-current=true]')?.scrollIntoView({ block: 'nearest' });
    }
  });
  document.addEventListener('dragenter', event => { if (event.dataTransfer?.types.includes('Files')) { event.preventDefault(); dragDepth++; $('drop-overlay').hidden = false; } });
  document.addEventListener('dragleave', () => { dragDepth = Math.max(0, dragDepth - 1); if (!dragDepth) $('drop-overlay').hidden = true; });
  document.addEventListener('dragover', event => { if (event.dataTransfer?.types.includes('Files')) event.preventDefault(); });
  document.addEventListener('drop', event => { if (event.dataTransfer?.files.length) { event.preventDefault(); dragDepth = 0; $('drop-overlay').hidden = true; readFile(event.dataTransfer.files[0]); } });
  window.addEventListener('beforeunload', event => { if (noteDirty) { event.preventDefault(); event.returnValue = ''; } });
  render();
})();
