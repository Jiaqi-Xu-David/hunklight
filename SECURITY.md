# Security

Hunklight handles potentially confidential source code. It does not execute that source or make network requests from the viewer. Generated reports include the original patch and all review notes; sharing them shares that content.

## Reporting a vulnerability

If GitHub private vulnerability reporting is enabled, use **Security → Report a vulnerability** in this repository. Do not put credentials, private patches, or an active exploit involving another user's data in a public issue. If private reporting is unavailable, open an issue asking for a private reporting channel without including exploit details.

Reports of script execution through patch content, accidental source disclosure, unsafe filesystem writes, or parser resource exhaustion are particularly useful. Include a synthetic reproduction and the affected version.

## Boundaries

- The hosted page must be trusted before source is pasted into it. For sensitive work, build from inspected source and use the offline file.
- A browser extension or compromised browser can still read rendered code.
- Filename-based labels do not identify vulnerabilities.
- CSP is defense in depth; it does not replace safe text rendering.
- There is no automatic redaction. Source that contains a secret still contains that secret in the report.

This project is maintained on a best-effort basis, with no guaranteed response time.
