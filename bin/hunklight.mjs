#!/usr/bin/env node
import { readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { createReport } from '../src/report.mjs';
import { parseDiff, reviewMarkdown, MAX_BYTES } from '../src/core.mjs';

const help = `Hunklight — turn a Git diff into a portable code review.

Usage:
  git diff --no-color | hunklight [options]
  hunklight changes.diff [options]
  hunklight --demo [options]

Options:
  -o, --output PATH  Output path (default: review.html; use - for stdout)
  --title TEXT       Review title
  --format FORMAT    html (default), json, or markdown
  --demo             Generate a review from the built-in sample
  --force            Overwrite an existing output file
  -h, --help         Show help
  -v, --version      Show version

Reads stdin or one local file. No network requests. No Git commands are run.
Limits: 8 MiB, 120,000 lines. Combined merge diffs are unsupported.
`;

async function main() {
  const args = process.argv.slice(2);
  let file, output, title = 'Code review', format = 'html', demo = false, force = false;
  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (arg === '--help' || arg === '-h') { process.stdout.write(help); return; }
    if (arg === '--version' || arg === '-v') { process.stdout.write('0.1.0\n'); return; }
    if (arg === '--demo') { demo = true; continue; }
    if (arg === '--force') { force = true; continue; }
    if (['--output', '-o', '--title', '--format'].includes(arg)) {
      const value = args[++i];
      if (!value || (value.startsWith('--'))) throw new Error(`Missing value for ${arg}.`);
      if (arg === '--title') title = value;
      else if (arg === '--format') format = value;
      else output = value;
    } else if (arg.startsWith('-') && arg !== '-') throw new Error(`Unknown option: ${arg}. Use --help.`);
    else if (file !== undefined) throw new Error('Provide exactly one input file, or pipe a diff through stdin.');
    else file = arg;
  }
  if (!['html', 'json', 'markdown'].includes(format)) throw new Error('Format must be html, json, or markdown.');
  if (demo && file !== undefined) throw new Error('Use --demo or an input file, not both.');
  let diff;
  if (demo) { diff = await readFile(new URL('../examples/demo.diff', import.meta.url), 'utf8'); if (title === 'Code review') title = 'Session hardening & retry backoff'; }
  else if (file && file !== '-') {
    // Read through a bounded stream, including when a special file is passed.
    const { createReadStream } = await import('node:fs');
    diff = await readBounded(createReadStream(file));
  } else {
    if (process.stdin.isTTY) { process.stdout.write(help); return; }
    diff = await readBounded(process.stdin);
  }
  const parsed = parseDiff(diff);
  if (!parsed.files.length) throw new Error('The diff is empty. Nothing to review.');
  const content = format === 'json' ? JSON.stringify(parsed, null, 2) + '\n' : format === 'markdown' ? reviewMarkdown(parsed, { title }) : await createReport(diff, { title, sample: demo });
  const target = output ?? `review.${format === 'html' ? 'html' : format === 'json' ? 'json' : 'md'}`;
  if (file && file !== '-' && resolve(file) === resolve(target)) throw new Error('Output must not replace the input diff.');
  if (target === '-') process.stdout.write(content);
  else {
    try { await writeFile(target, content, { encoding: 'utf8', flag: force ? 'w' : 'wx', mode: 0o600 }); }
    catch (error) { if (error.code === 'EEXIST') throw new Error(`${target} already exists. Choose another path or pass --force.`); throw error; }
    process.stderr.write(`✓ ${target} — ${parsed.fileCount} files, +${parsed.additions} / −${parsed.deletions}\n`);
  }
  for (const warning of parsed.warnings) process.stderr.write(`Warning: ${warning}\n`);
}

async function readBounded(stream) {
  const chunks = []; let size = 0;
  for await (const chunk of stream) {
    const bytes = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    size += bytes.length;
    if (size > MAX_BYTES) { stream.destroy(); throw new Error('Input exceeds the 8 MiB limit.'); }
    chunks.push(bytes);
  }
  return Buffer.concat(chunks).toString('utf8');
}
process.stdout.on('error', error => { if (error.code === 'EPIPE') process.exit(0); throw error; });
main().catch(error => { process.stderr.write(`Hunklight: ${error.message}\n`); process.exitCode = 1; });
