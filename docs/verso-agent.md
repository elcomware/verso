# Studying Verso Agent

Verso Agent is a private, dependency-free TypeScript package. Its [public entry point](../frontend/src/verso-agent/index.ts) implements the [v1 contract](../frontend/src/verso-agent/contract.ts). The editor owns the screens and every operation that reads or writes device data.

## Run it without Verso

Run the [example](../frontend/src/verso-agent/example.mjs) from the repository root with Node 24. To study it separately, copy the [package directory](../frontend/src/verso-agent) into an empty folder and run `node example.mjs` there. No installation, account, dictionary download, browser or model is required.

```sh
node frontend/src/verso-agent/example.mjs
node --test frontend/tests/wizard-contract.test.mjs
```

The contract test copies the package to a fresh directory and runs a separate caller twice. Both outputs must match. The package type check uses the editor’s installed compiler with ES2022 types only.

```sh
cd frontend
node_modules/.bin/tsc -p src/verso-agent/tsconfig.json
```

## Follow one decision

Start with “School admissions, parents, duplicate document requests” and the instruction “Send each family a checklist before asking for documents.”

| Step | Decision rule | Result in the example |
| --- | --- | --- |
| Interpret | Normalise case and accents for matching. Score complete multiword cues with three points and single words with one. The highest positive score wins. A tie asks the writer to choose a subject or give a key point. Repeating the same word adds no points. | “School admissions” scores three and “admissions” scores one. Four is a match score. |
| Recommend | The matched context suggests a purpose, audience and formats. The host limits available choices. | The agent suggests post, carousel and infographic. The example caller offers carousel and post. |
| Rank | Multiply the saved preference by ten and subtract the zero-based position in the purpose’s editorial order. A warm tone adds 3.5 to questions. A formal tone adds 3.5 to steps. Sort in descending order, skipping excluded titles. | With no votes and a guiding purpose, steps comes first. All six options contain “parents”. |
| Choose | The example takes the first option. In Verso the author chooses or types the headline. | “A school admissions checklist for parents” becomes the shared heading. |
| Fit | Reserve the shortest complete option for every section. Spend spare words in reading order. Locked sections have a single option. | The carousel has a cover and four sections. The whole title and every section heading count towards the word limit. The caption has a separate limit. |
| Revise | Lock the first section. Revise index 1. Fix every other position and retain the caption. | “Show families what arrived and when.” changes to “Send a receipt naming each file you received.” The checklist remains intact. |
| Reject | Attempt a five-word limit with the same approved sentence. | The current rules require at least 45 words. The failed request leaves the accepted draft usable. |
| Review | Validate the active format and advance once more. | The revised example has 57 words. Stage 4 is Review. The example exits without creating a project or publishing anything. |

Try changing the required phrase, the purpose or one preference. Compare `explain` with `headings`. Replacing the topic with an unfamiliar term and clearing the facts produces `fact-required`. Choosing **Use my own topic** sets `brief.literal` and bypasses automatic topic interpretation.

## A subject with more than one meaning

Enter “Passation de projet et demande de financement”. Both phrases receive three points. The initial match has a null domain and two entries in `explain(brief).alternatives`. Pick **Rédiger une demande de financement** to set `brief.focus` to `funding`. The choice survives a reload. Editing the topic clears the old choice. An unrelated focus supplied by an adapter is ignored. The literal switch bypasses both.

For “Customer support”, compare the audience “Our customers” with “Customer support team”. The customer's draft describes how to report an issue. The team’s draft explains how to respond. The French example uses “Service client” with “Nos clients”. A mixture of customer and staff roles disables the customer-specific voice. No account data, saved words or source notes participate in topic scoring.

Choose **Why these headlines?** for the applied purpose, tone, matched clues and preference status. **More ideas** keeps up to 36 previous choices in an exclusion list. When all suitable titles are spent, use **Show previous ideas** or enter your own. The selected title stays unchanged.

## The v1 contract

For the new context lookup, grammar checks, open resources and repeatable timings, see the [writing reference](writing-reference.md).

Callers retain their own plain data. The package never stores a campaign between calls.

| Call | Inputs and result |
| --- | --- |
| `start`, `validState` | Create a version 1 campaign or validate stored data. Retain incompatible originals for recovery. |
| `analyse`, `explain` | Read the brief. Return the proposed subject, audience, keywords, goals, formats, matching cues and ranking. |
| `headings` | Accept a required phrase, excluded titles, seed, weights, previous headline and revision style. Empty options mean no match. |
| `advance` | Supply campaign, available formats, page allowance and interface language. Replace state on success and inspect warnings per format. On failure read the code and message. |
| `build` | Pass state, format, count, word limit, page allowance, French interface flag and optional revision target. Replace only a successful variant. A revision tries up to eight seeds. Changing the brief marks old drafts stale until explicitly reapplied. |
| `vote` | Update a workspace preference bounded from −8 to +8. Pausing learning stops new votes. No model is trained. |
| `sentences` | Lend a language index with a `has` method. Receive closing lines with role and verb. Only the caller can apply a choice. |
| `modeDecision` | Evaluate supplied device or provider facts. Return eligibility and reason codes. Missing capabilities never cause an automatic switch. |

Keep [the data types](../frontend/src/verso-agent/types.ts) readable by old fixtures when adding optional fields. For a breaking change, add a new contract, version-specific reader and migration tests. Never overwrite a stored original on a failed migration.

## Where to make changes

| Area | Entry point | Responsibility |
| --- | --- | --- |
| Topic knowledge | [lexicon.ts](../frontend/src/verso-agent/lexicon.ts) | Nine bilingual topics including [funding, support and handover](../frontend/src/verso-agent/practice.ts). Three specialised perspectives. Add cues and complete variants for both languages. |
| Composition | [engine.ts](../frontend/src/verso-agent/engine.ts) | Matching, ranking and word budgets. The solver chooses among authored possibilities. It cannot research a new topic or verify facts. |
| Revision and flow | [campaign.ts](../frontend/src/verso-agent/campaign.ts) and [workflow.ts](../frontend/src/verso-agent/workflow.ts) | Defaults, constraints, protected passages, conflicts and five steps. |
| Language | [spelling.ts](../frontend/src/verso-agent/spelling.ts) and [sentences.ts](../frontend/src/verso-agent/sentences.ts) | Word lookup, prefixes, accent restoration, single-edit corrections and sentence patterns. |
| Editor | [Wizard.tsx](../frontend/src/features/wizard/Wizard.tsx), [storage.ts](../frontend/src/features/wizard/storage.ts) and [outputs.ts](../frontend/src/features/wizard/outputs.ts) | Screens, local autosave, permissions, brand, preview and editable projects. The [document adapter](../frontend/src/features/articles/wizardDocument.ts) creates article and book structures. |
| Modes | [modes.ts](../frontend/src/verso-agent/modes.ts) | No AI is the working mode. Local and connected eligibility checks use test reports. Neither optional provider is wired into the wizard. |

## How the word bank works

[The build](../frontend/dictionaries.mjs) expands the pinned British and US English SCOWL packages and French Grammalecte 7.5 with Hunspell Reader. It normalises case and apostrophes, sorts folded lookup keys, removes duplicates and adds a few public editing terms. Accented spellings remain explicit. French elisions such as “l’école” can be checked without storing every prefix. The app opens one compressed language index on demand. Its cache releases its reference after a minute of inactivity. An open review still owns its index.

The **Dictionary licences** and **Sources** links include the [British](https://github.com/wooorm/dictionaries/tree/main/dictionaries/en-GB) and [US English](https://github.com/wooorm/dictionaries/tree/main/dictionaries/en) notices. [French data](https://github.com/wooorm/dictionaries/tree/main/dictionaries/fr) and the expanded French list carry [MPL 2.0](https://www.mozilla.org/en-US/MPL/2.0/). The local archive contains the original dictionaries, affix files, expanded French list, supplement and notices.

For a French school brief, the action pattern pairs “vérifier” or “consulter” with “la liste des pièces à fournir”. The guide rule forms a plural imperative. It accepts “Vérifiez la liste des pièces à fournir.” only if the dictionary contains the required forms. Invitation and question rules use different syntax. A missing form triggers another candidate. If none fit, the list stays empty. This small grammar cannot validate arbitrary French agreement.

Focus a writing field and press **F7** or use the spelling button. Choose one replacement, ignore one occurrence or remember a word in the current workspace and language. Saved terms can be removed. They never enter the shared index, sentence patterns or a model. The checker processes the current paragraph. Proper nouns, compounds and words with multiple errors may need manual review.

### Managing private material

**Settings → Writing** manages up to 500 private word entries per language in a workspace. It supports add, edit, search, forget, confirmed reset and the default checking switch. A saved word can supply a spelling correction. It cannot silently enter a draft. The separate approved points list holds up to 30 entries in total, each with an optional source. Picking a point copies its wording into the brief. Its private source stays in the library. Revoking approval removes it from future choices and preserves existing authored text.

### Reviewing and withdrawing a source

The [point library](../frontend/src/verso-agent/points.ts) distinguishes facts, products, services, problems, preferred terms and previous publications. Use Settings → Writing to save for review or approve. A pending or revoked entry cannot become a suggestion. Selecting an approved entry adds just its language and wording to the brief. When another tab withdraws approval, the wizard checks the saved state again. Existing authored paragraphs remain intact. A legacy R6 record is accepted only in its original unlabelled shape.

The [browser exercise](../frontend/tests/wizard-library.e2e.mjs) checks explicit selection, source isolation, withdrawal, concurrent changes and resuming in both languages. The [draft exercise](../frontend/tests/wizard.e2e.mjs) rewrites one section, moves it, types into its neighbour and then reverses those operations. A new edit after undo clears redo. History is bounded to 12 steps.

## What remains separate

One local brief per workspace holds independent variants. A new brief replaces previous wizard drafts after confirmation. Save projects you wish to keep in their editors. Editing a project does not synchronise its source. Video opens a timed storyboard. Add real clips in Video. Media search is an explicit online action. Selecting a network is a preview decision, never consent to post.

Local AI would require an installed compatible model, sufficient resources and user opt-in. Connected AI would need an approved account, provider, model, declared price and request-specific consent. A future adapter must issue fresh request identifiers and consume each approval once. The policy function cannot download, send or bill.

See the [Scrum track](wizard-sprint.md) for open work and verification commands.

## R6 owner test · 28 December 2026

See [R6 verification](verso-r6-verification.md) for the isolated Linux build, cross-version data checks and measured performance. The operator may continue testing R5 separately.

## Earlier screen review

The latest [grammar reference](writing-reference.md) covers the current rules, test corpus and performance run. The review uses a private development build ahead of R5. The 201 frontend tests include 52 focused wizard checks. All 130 browser suites passed across the integration run and targeted reruns. The 34-suite second pass included all ten initial failures. The seven wizard and spelling suites ran again after wrapping the longest French suggestion at 320, 390, 768 and 1,380 pixels.

A disposable Linux GTK session displayed “The school send a checklist.” and applied “sends” on acceptance. With 18 Chromium review cycles, closed-state counts stayed at two documents, 1,031 nodes and 590 listeners. JS heap rose from 8,457,764 to 8,825,996 bytes. One recent dialog and canvas remained reachable. The drag regression test covered a transient preview, cancellation, full-size commit, undo, redo and deferred save. Extended device tests remain open.

## Previous checkpoint · 27 December 2026

The working branch is ahead of the private R5 owner archive. The archive SHA-256 remains the value in [the R5 record](verso-r5-verification.md). No release, purchase, invitation, account connection, upload of content to an AI provider, scheduling or public posting was part of this check.

- 181 frontend tests passed, including 47 focused on the agent, its adapters and the dictionaries. Strict TypeScript checks passed both inside the application and in the isolated package.
- All 121 pre-existing browser suites passed in the integration sweep. The six new suites cover visual drafts, documents, responsive layout, lifecycle, spelling and styled corrections. The wizard layout matrix covers five steps, nine viewport sizes, two interface languages and two themes.
- The native GTK session used a disposable Linux profile and virtual display. F7 offered English “work” and French “développement”. A French post reached Design with editable text. These are local smoke tests, not physical-device certification.
- During one Chromium lifecycle run after warm-up, the closed state retained 2 documents, 1,789 nodes and 642 listeners across 18 preview reopen cycles. JS heap rose from 7,405,708 to 7,759,508 bytes. One recent detached dialog and canvas stayed reachable. That count did not increase. Total process memory, long sessions and physical-device drag latency remain open.
- The production build has 124,339 English and 450,038 French entries. The frontend checks exercise missing-file recovery and reopening the offline editor with networking disabled. They compare the expanded French source to the shipped index and verify the expected licences.
- Server, pure Go, commercial-tag, race and vet checks passed locally. The existing asset review continues to withhold distribution. No external provider or live commercial test was used.

To reproduce the editor checks after installing the pinned frontend dependencies and the project’s test browser, run the following in a clean checkout.

```sh
npm --prefix frontend test
npm --prefix frontend run build
go build -tags server -o bin/verso-server .
bash packaging/acceptance.sh wizard wizard-fit wizard-documents wizard-lifecycle spelling spelling-rich grammar-context browser-drafts
python3 packaging/scrum.py --check
```
