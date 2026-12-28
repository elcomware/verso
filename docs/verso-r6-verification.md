# Verso R6 · private Linux verification

28 December 2026 · x86-64 · unsigned owner build

| Item | Verified value |
| --- | --- |
| Filename | Verso-1.0.0-alpha.12-Linux-x64-R6.zip |
| Bytes | 32,829,124 |
| SHA-256 | `c09dd1461da415ff8016cfe3a8b61baf8d74104413d454bc5e024f27b32a843f` |
| Application | `3f4317b38ec732acbd97959e779dedd2afee45c5` |
| Source tree | `f5556ed742ef83547269a827cb7dee8a84214870` |
| Packaging | `fc2ce00bf37bfba1bb0ec40f03a136ee6ef14903` |
| Toolchain | Go 1.26.3, Node 24.24.0 |

## First run

Extract into a fresh directory, close R5 and keep a backup of the existing test folder. Open a terminal in the extracted Verso directory. Run `sha256sum -c SHA256SUMS`, then `./start-test`. A graphical session, GTK 4 and WebKitGTK 6.0 are required for the native edition. The alternative `./start-test --web` uses a separate local profile and listens on 127.0.0.1 port 7813. The test launcher uses the prior alpha profile for the chosen edition when present. Do not run R5 and R6 on the same profile simultaneously.

## Changes worth testing

- In New content, use Content wizard with “grant proposal”, “customer support” or “passation de projet”. A brief that fits two subjects equally lets you choose one. Compare writing to a customer with writing to the service team. Try the ranking explanation, a lower-ranked opening and a reset. The [module guide](verso-agent.md) and [language reference](writing-reference.md) describe the rules and limits.
- In Settings → Writing, add an English term, switch to French, and try the workspace check preference. An approved point can include a private source. Choosing the point copies only its wording. Revoking it does not rewrite existing drafts.
- Pages and Scenes have a single search, filter and reorder row. In Books, page options put front and back entries directly beneath their matter. Try Preface, Introduction, References and Index. Only main text has a chapter hierarchy. Roman folios precede the Arabic sequence. These identify editorial sheets. A long sheet can span multiple physical pages at print time.
- On the cover, Undo, Redo and removal share the toolbar along the top edge. Removing the entire cover requires confirmation. Removing a selected added element is a separate reversible action. The inspector opens and closes with double chevrons.

## Verification

The 218 unit tests, editor TypeScript build, independent agent type check, Go server, pure Go, commercial-tagged unit tests, vet and server race runs all passed locally. No live account, paid service or publishing operation was used.

The browser sweep and targeted reruns covered all 132 listed suites. A test runner was regenerated during the first sweep and four shells reported a truncated cleanup command after their browser assertions. Each suite was rerun successfully using a stable runner. A saved-point button's accessible name was corrected after the vocabulary suite exposed its source note. Subsequent runs passed.

The archive was built from the pinned Git tree with clean offline dependencies. Both executables contained the 80 expected resources. The 22-entry archive passed integrity, file inventory, executable-bit, account-data and private-asset checks. It contains the dictionary sources and notices. The private brand bundle, account service, user projects and service credentials are excluded.

The extracted native launcher opened on a disposable Linux X11 display. A guest entered a grant proposal and requested local closing lines. The browser launcher served the editor and rejected a second opener. Against the extracted server, twelve suites covered the cover, layout, book structure, 200-page writing flow, page search, grammar, spelling, rich fields, vocabulary, wizard, repeated preview and drag behavior. An additional bilingual ranking check verified pause, reset, lower-ranked selection and recovery. See [measured performance](performance.md) for remaining gaps.

The cross-version test created its own R5 data, including an article draft, a project and a manual scheduled post with a photograph. R6 opened the original, created an offline wizard carousel and reopened both projects after a restart. The original database rows and media were unchanged. No owner profile was opened. The R5 archive still has its [recorded digest](verso-r5-verification.md).

## Repeat from the private branch

Use a checkout containing the application revision and packaging commit. Supply an unused absolute working directory, a populated npm cache, the Go modules, Chromium and the normal Linux build tools.

```sh
bash packaging/owner-linux/build.sh 3f4317b38ec732acbd97959e779dedd2afee45c5 "$work"
node frontend/tests/r5-compat.mjs "$r5/Verso/verso-server" "$work/extracted/Verso/verso-server"
bash packaging/acceptance.sh wizard-ranking wizard-lifecycle page-search vocabulary
```

The last command uses the current local editor build. Use only isolated test profiles. Leave public distribution, signing, owner credentials, paid services, invitations and merges on hold.
