# Contributing

Thanks for helping make code review easier. Small, focused changes are welcome.

## Run locally

Node.js 20+ is enough. There are no package dependencies to install.

```sh
npm run check
npm run dev
```

The development server binds only to `127.0.0.1`. Set `PORT` to choose another port.

## Source map

| File | Responsibility |
| --- | --- |
| `src/core.mjs` | Pure parser, classifications, split rows, and Markdown export |
| `src/app.js` | Browser interaction and DOM rendering |
| `src/template.html` | Accessible application shell |
| `src/style.css` | Dark/light and responsive styles |
| `src/report.mjs` | Single-file assembly, safe JSON, and script CSP hash |
| `bin/hunklight.mjs` | Bounded local/stdio input and CLI options |
| `examples/demo.diff` | Synthetic demo patch; not production application code |
| `test/` | Parser, report security, and CLI regression tests |

## Before opening a pull request

- Explain what a user does before and after the change.
- Add a small regression fixture for parsing behavior or data-loss bugs.
- Run `npm run check`.
- For UI changes, check narrow and wide layouts, keyboard use, and both themes.
- Export a review with notes, reopen it offline, and check its contents.
- Do not add analytics, automatic source uploads, or browser persistence.
- Do not add a runtime dependency without discussing the tradeoff first.

Keep the parser independent of the DOM and Node filesystem. Render input as text, never as HTML. Changes to the bundle must continue to produce a matching CSP hash. Generated `dist/` output is not checked in.

## Bug reports

Include the smallest diff that reproduces the problem, your browser or Node version, and what you expected. Replace real credentials and private code with synthetic examples before posting. For confidential security reports, use the repository's private vulnerability reporting if enabled; see [SECURITY.md](SECURITY.md).
