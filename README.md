<h1 align="center">± Hunklight</h1>
<p align="center"><strong>Big diff. Clear picture.</strong><br>Turn a Git diff into a portable, offline code review.</p>
<p align="center"><a href="https://Jiaqi-Xu-David.github.io/hunklight/">Try the demo</a> · <a href="https://github.com/Jiaqi-Xu-David/hunklight/releases">Download</a> · <a href="README.zh-CN.md">简体中文</a></p>

Hunklight turns a patch into **one self-contained HTML file** with a change map, searchable diffs, review notes, and progress tracking. Open it in your browser. Review on a train. Send the file to a teammate. Export feedback as Markdown for a coding agent.

No account, server, API key, or runtime dependency. MIT licensed.

[![Hunklight: a file change map, searchable diff, review progress, and a note in one offline page](docs/preview.jpg)](https://jiaqi-xu-david.github.io/hunklight/)

## Try it in 30 seconds

**Browser:** open the [demo](https://Jiaqi-Xu-David.github.io/hunklight/) and choose **Open your diff**, or drop a `.diff` / `.patch` file onto the page. Use **Save review .html** to keep an offline copy, including your notes.

**Offline from the start:** [download hunklight.html](https://github.com/Jiaqi-Xu-David/hunklight/releases/latest/download/hunklight.html), open it in your browser, and load a patch. No installation needed.

**CLI:** requires Node.js 20 or newer. Install directly from this repository:

```sh
npm install -g github:Jiaqi-Xu-David/hunklight
git diff --no-color | hunklight
```

Open the generated `review.html`. That's the whole app and your review, together.

Or run from a clone without installing anything:

```sh
git clone https://github.com/Jiaqi-Xu-David/hunklight.git
cd hunklight
node bin/hunklight.mjs --demo -o sample.html
```

The package is not currently published to npm. Use the GitHub install command above, not `npx hunklight`.

## What you get

| Feature | Why it helps |
| --- | --- |
| Proportional change map | Find files with the most changed lines before diving in |
| Unified and split views | Read the same patch in the layout that suits you |
| Search paths and code | Filter files and highlight matching source text |
| Generated-file filter | Hide common lockfiles, bundles, and generated directories |
| File review status | Keep your place; show only unreviewed files |
| Per-file notes | Keep feedback next to the code it refers to |
| Portable HTML export | Carry the diff, notes, and progress in a single offline file |
| Markdown export | Hand feedback to a teammate, Codex, Claude Code, or any editor |
| CLI JSON output | Use parsed hunks and line numbers in your own tools |
| Keyboard navigation | `J` / `K` for files, `R` to review, `/` to search |

## Everyday workflows

```sh
# Uncommitted changes
git diff --no-color | hunklight --title "Before I commit"

# Staged changes
git diff --cached --no-color | hunklight -o staged.html

# Changes on a branch since it diverged from main
git diff main...HEAD --no-color | hunklight --title "Feature review"

# A single non-merge commit
git show --format= --no-color HEAD | hunklight -o commit.html

# A saved patch
hunklight changes.patch -o changes.html

# Machine-readable output
git diff --no-color | hunklight --format json -o -

# Initial Markdown checklist
git diff --no-color | hunklight --format markdown -o review.md
```

For merge commits, choose a comparison explicitly with `git diff BASE HEAD`, or use `git show --format= --no-color --diff-merges=first-parent`. Hunklight rejects combined merge diffs rather than showing an incomplete review.

Output files are not overwritten unless you pass `--force`. Hunklight only reads a diff and writes a report; it never invokes Git or applies a patch.

### Review code from a coding agent

1. Generate a diff after the agent finishes a change.
2. Read the actual changes in Hunklight. Add specific feedback to each file.
3. Export notes as Markdown.
4. Give the notes to the agent in the same repository and ask it to address them.

Hunklight does not connect to an AI service or claim to verify the code. Review status is your own checklist.

### Use the parser as a library

```js
import { parseDiff, reviewMarkdown } from 'hunklight';
import { createReport } from 'hunklight/report';

const parsed = parseDiff(diffText);
console.log(parsed.files[0].hunks[0].lines);

const html = await createReport(diffText, { title: 'Release review' });
const checklist = reviewMarkdown(parsed, { title: 'Release review' });
```

`parseDiff` is a pure function. `createReport` uses Node.js to assemble the bundled assets. See [the format reference](docs/FORMAT.md) for the returned structure and compatibility details.

## Privacy and boundaries

- The viewer does not upload source, send analytics, fetch fonts, or make runtime network requests. Clicking the GitHub links navigates to GitHub. Loading the hosted demo contacts its hosting provider.
- Source and feedback stay in tab memory until you explicitly export. There is no automatic browser storage. Save the HTML before closing the tab if you need to keep your notes.
- An exported report **contains the full input diff and review notes**. Treat it as source code and share it only with people allowed to see that code. Hiding generated files does not remove them from the export.
- Code and notes are rendered as text. Exported JSON escapes HTML delimiters, and the HTML uses a hash-based script policy with network connections disabled.
- Security and infrastructure labels are filename-based review cues, not vulnerability detection.

## Supported input

Standard Git unified diffs and plain unified diffs, including additions, deletions, renames, copies, mode changes, UTF-8 / quoted paths, and no-final-newline markers. Binary changes are listed as metadata; binary contents are not displayed.

Limits: **8 MiB / 120,000 lines** per input. The first 1,500 rows of the selected file render initially; more can be loaded on demand. The map shows up to 60 filtered files, while the file list includes all matching files. This is a lightweight review tool, not a replacement for a full IDE on enormous repositories.

Split view pairs adjacent removed/added blocks by position. There is no semantic line matching or syntax highlighting. Unsupported formats include combined merges, word diffs, raw Git output, and context diffs. Incomplete hunks are flagged, and their counts may be partial.

## Development

```sh
npm test          # Node's built-in test runner; no npm install needed
npm run build     # dist/index.html, self-contained
npm run dev       # http://127.0.0.1:4173
npm run check     # syntax checks, tests, and build
```

Read [CONTRIBUTING.md](CONTRIBUTING.md) for the small source layout and how to add parser fixtures. To host a copy, serve `dist/index.html` from any static host. The included Pages workflow publishes `main` once GitHub Pages is configured to use GitHub Actions.

## Contributing

Useful small contributions include real-world parsing fixtures (with private code removed), accessibility fixes, and clearer feedback export. Bug reports with a tiny reproducible diff are especially helpful.

If Hunklight makes a review easier, a star helps other developers find it.

## License

[MIT](LICENSE) © Jiaqi Xu.
