# Input format and API

The parser follows the standard unified patch structure described in the [Git diff format documentation](https://git-scm.com/docs/diff-format). It is designed for review, not patch application or byte-for-byte reconstruction.

## `parseDiff(text)`

Returns this structure:

```js
{
  files: [{
    id: 'f0',
    path: 'src/example.js',
    oldPath: 'src/example.js',
    newPath: 'src/example.js',
    status: 'modified', // added | deleted | renamed | copied
    additions: 1,
    deletions: 1,
    binary: false,
    cues: [],
    metadata: [],
    hunks: [{
      header: '@@ -1 +1 @@',
      oldStart: 1, oldCount: 1,
      newStart: 1, newCount: 1,
      lines: [
        { type: 'delete', text: 'old', old: 1, new: null },
        { type: 'add', text: 'new', old: null, new: 1 }
      ]
    }]
  }],
  warnings: [],
  fileCount: 1, additions: 1, deletions: 1,
  hunks: 1, binaryCount: 0
}
```

Line types are `add`, `delete`, `context`, and `meta`. `meta` represents a no-final-newline marker and has no line numbers. IDs are positional within one patch, not stable across different inputs.

ANSI terminal sequences are removed and CRLF is normalized for display. Git's quoted paths are decoded, including octal-escaped UTF-8. Default `a/` and `b/` prefixes are removed in Git-format headers; plain unified diff paths are preserved. Custom Git prefix settings are not supported.

Whitespace-only input returns an empty result. Non-patch text, combined merge diffs, excessive input, and unsafe numeric ranges throw errors. Truncated hunks produce warnings and partial counts. This API is not a general-purpose patch validator.

## `createReport(diff, options)`

Asynchronously returns an HTML string. Available options:

```js
{
  title: 'Release review',
  sample: false,
  notes: { f0: 'Check the timeout.' },
  reviewed: { f0: true }
}
```

Notes and reviewed IDs must refer to the same diff. The output contains embedded CSS, JavaScript, the original diff, and the synthetic demo. There are no external scripts, fonts, or stylesheets.

## `reviewMarkdown(parsed, state)`

Returns a per-file Markdown checklist with changed-line counts and reviewer notes. It does not include the full source patch. The same `title`, `notes`, and `reviewed` fields are accepted.

## `splitLines(lines)`

Pairs consecutive deletion/addition blocks by position. Each returned row has `left` and `right`, either an original line object or `null`. Context and metadata rows appear on both sides. No syntax-aware alignment is attempted.
