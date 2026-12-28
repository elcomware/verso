# Verso Agent and Content Wizard · 28 December 2026

Verso Agent turns a short brief into editable content with local rules. The Content Wizard guides the author through each decision and hands approved work to Write, Design or Video for editing before Publish. Keep the engine independent of the interface so it can be tested, studied and reused.

The first release covers No AI. Local AI and Connected AI are optional follow-up work. The wizard has its own story count alongside the [baseline audit](scrum-audit.md) and [Pro sprint](pro-sprint.md). R5 remains the [comparison build](verso-r5-verification.md).

| Stories | Backlog | Active | Review | Blocked | Done |
| --- | --- | --- | --- | --- | --- |
| 45 | 3 | 6 | 18 | 0 | 18 |

## Intended operating modes

| Mode | Availability | Author controls |
| --- | --- | --- |
| No AI | Default on every supported target. No model, provider account or network is required. | Use approved facts, editorial patterns, constraints and local assets. Online media search requires a separate explicit action. |
| Local AI | Optional on an eligible device with a compatible, separately installed model and runtime. | Show resource requirements and verify the selected workflow before use. Keep inference on the device. Preserve the draft if resources are insufficient. |
| Connected AI | Optional with a compatible provider, network access and the user’s own authorised account. | Show exactly what will leave the workspace and who pays. Require explicit approval for each request. No shared keys or company-funded credits. |

## Delivery plan

Dependencies identify the inputs to each story. Related work can proceed in parallel. Use simulated accounts and disposable projects for tests. A completed story does not authorise a live post, charge or distribution.

### 1. Brief and content library

| Story | Deliverable | State | Depends on | Acceptance criteria |
| --- | --- | --- | --- | --- |
| CW-01 | Understand a few keywords | Done | — | Suggest a subject and audience from an English or French topic. Let the author correct the interpretation, choose a goal, language and tone, and add facts and a closing action. Keep an unfamiliar topic editable. |
| CW-02 | Build an approved library | Active | CW-01 | Store products, services, audience problems, preferred terms, previous publications and facts with source and approval state. Reuse only selected, approved material. Revoking a fact removes it from future suggestions. |
| CW-03 | Separate client work | Review | CW-01 | Switch client, organisation and account, then sign out. Drafts, brand terms, assets and preference history from one context must never appear in another. Keep private company assets out of sample projects. |

**CW-01** English and French examples matched school admissions, school websites and brand identity. An unfamiliar topic required a fact. Audience changes affected the draft. Verified with the engine and campaign unit tests and the wizard browser test.

**CW-02** The approved points library supports author approval, an optional private source, editing, revocation and explicit selection. Removing a source point preserves previously authored text. Separate material categories and approval workflows remain open. Run the vocabulary suite and the workspace storage tests.

**CW-03** Actual workspace changes, organisation changes and sign-out were exercised for private dictionaries. Preference sync excluded the private terms. Extend the same matrix to draft assets and all ranking history. Run vocabulary, organisations, preferences and wizard-ranking in new profiles.

### 2. Editorial techniques and titles

| Story | Deliverable | State | Depends on | Acceptance criteria |
| --- | --- | --- | --- | --- |
| CW-04 | Offer different opening angles | Done | CW-01 | Offer distinct, relevant alternatives using questions, problem and solution, benefit, practical steps, contrast and direct advice. Check for duplicates, unsupported promises and invented numbers. |
| CW-05 | Refine a headline | Done | CW-04 | Edit a suggestion, keep chosen words and try another angle. Let the author shorten, strengthen or formalise the wording, request more options and approve a final title. Explain when no valid alternative remains. |
| CW-06 | Rank suitable choices | Done | CW-04 | Score relevant terms, editorial fit, tone, novelty and available preference signals. Identical inputs and history give a stable order. Show a reason for recommendations and let the author override them. |

**CW-04** Six editorial angles returned distinct suggestions. Both languages produced copy for all seven formats from the local catalogue. Verified with the engine unit tests.

**CW-05** The browser exercised all four style choices, a manually entered headline and retained terms. Exclusion, option exhaustion and deliberate restoration preserve the current selection. Run wizard, wizard-performance and wizard-ranking, together with the engine tests.

**CW-06** Ranked topics use distinct complete words and phrases. Ties offer a choice. A selected subject persists on reopening. The rationale explains clues, purpose, tone and preference state. A bounded list excludes recent headlines. Run wizard, wizard-ranking and wizard-performance. Check the bilingual topic fixtures in wizard-topics.test.mjs.

### 3. Length, structure and copy

| Story | Deliverable | State | Depends on | Acceptance criteria |
| --- | --- | --- | --- | --- |
| CW-07 | Agree on a structure | Done | CW-01 | Suggest editable word and section limits by format. Distinguish the cover from content pages and captions from body words. Reject impossible or unsupported counts before creating a project. |
| CW-08 | Compose from approved material | Done | CW-01, CW-04, CW-07 | Generate an opening, ordered sections, closing action and caption from the brief, facts and writing patterns. Use the requested language throughout. Ask for missing evidence. Never invent names, results, prices or testimonials. |
| CW-09 | Resolve conflicting constraints | Review | CW-07, CW-08 | Preserve manually locked wording, required facts, brand rules, destination limits and section count. Shorten flexible passages first. If no draft fits, explain the conflict and offer a fix without discarding edits. |

**CW-07** The count excludes the cover. Tests checked section and page ceilings, invalid values and a separate caption limit. A ten-word conflict preserved the previous draft. Verified with the engine and campaign unit tests and the wizard browser test.

**CW-08** English and French drafts kept user points and a closing action. Unknown subjects required source material. Extra facts remained available in the caption. Verified with the engine and campaign unit tests.

**CW-09** A locked closing section survived a shorter budget and selective revision. Removing a locked section or exhausting alternatives returned an error. Check brand and destination rules together.

### 4. Guided editing

| Story | Deliverable | State | Depends on | Acceptance criteria |
| --- | --- | --- | --- | --- |
| CW-10 | Start from New content | Review | CW-01 | Open Content Wizard alongside existing creation paths. Move forward and back without losing values. Keep progress, the current decision and one clear next action visible. Leave Home and the release calendar intact. |
| CW-11 | Revise only what changed | Review | CW-05, CW-08 | Edit or regenerate a chosen section. Keep approved headings and neighbouring copy intact. Show the resulting word count, allow another revision and restore a previous version. |
| CW-12 | Recover unfinished work | Done | CW-03, CW-10 | Close, reopen and resume a local draft with its choices and locks. Distinguish resume, discard and start again. Test unavailable storage, malformed data and quota exhaustion without corrupting saved projects. |

**CW-10** The New content path completed five stages and recovered a previous draft. A full keyboard, back-navigation and responsive pass remains open.

**CW-11** Rewriting one paragraph kept neighbouring edits, a fixed closing action, the caption and other formats. Verify the undo control after rewriting and moving sections.

**CW-12** A caption survived closing and reloading. A new brief cleared draft text and retained bookmarked points. Isolated tests covered a stale writer, denied storage, invalid data and exhausted quota. Verified with the campaign unit tests and the wizard browser test.

### 5. Design and media

| Story | Deliverable | State | Depends on | Acceptance criteria |
| --- | --- | --- | --- | --- |
| CW-13 | Suggest a visual treatment | Review | CW-08 | Suggest a fitting layout and local image, illustration or background by subject and format. Let the author accept, replace or skip each suggestion. Check brand colour, contrast, crop and editable text placement. |
| CW-14 | Find free images and footage | Active | CW-13 | Show the exact search terms and sources before an explicit online search. Preview several candidates, retain source, credit and licence information, and ask before import. Preserve the draft after rejection, missing results, quota errors or an offline retry. |
| CW-15 | Build a real sequence | Review | CW-08 | Map sections to an editable storyboard and timed captions. Combine at least two approved clips, trim, reorder and export. Check the result against the timeline. Distinguish footage from procedural motion and keep the source clips unchanged. |

**CW-13** Image confirmation, alternative text, editable book cover and a low-contrast kit passed. The layout study sampled 576 standard and 1,512 long-copy cases. Check crop and replacement across all formats.

**CW-14** The review step links to media selection. Validate search terms, source permissions, offline fallback and replacement inside the wizard.

**CW-15** A four-page timed storyboard opened in Video and saved. The wizard still needs an end-to-end two-clip footage selection and export test.

### 6. Campaign formats and editor handoff

| Story | Deliverable | State | Depends on | Acceptance criteria |
| --- | --- | --- | --- | --- |
| CW-16 | Choose one or several outputs | Review | CW-01 | Recommend a post, carousel, infographic, diagram, video, article or book. Let the user select and clear individual formats, explain unavailable options and require a valid selection. |
| CW-17 | Open editable visual content | Done | CW-08, CW-16 | Open the approved copy as a post, carousel, infographic, diagram or video with the appropriate existing tools. Verify page order, editable layers, language and caption. Respect format, plan and project limits. Keep prior work safe. |
| CW-18 | Continue long-form work | Review | CW-08, CW-16 | Open an article or book in the shared editor. Preserve headings, order, body text and language. Change a paragraph, save and reopen, then check article handoff and book print output. |
| CW-19 | Coordinate the campaign | Review | CW-16, CW-17, CW-18 | Keep one approved brief with separate editable variants. Rebuild one format without overwriting another. Make shared changes explicit and preserve valid siblings after a failed creation, cancellation or retry. |

**CW-16** The checklist selected all seven formats and cleared them for a document-only run. Check the explanations for unavailable formats and zero selections.

**CW-17** Five visual projects opened in the appropriate editor and saved with the expected page counts. Transfer tests retained approved copy and rejected text that could not fit. Verified with the outputs unit tests and the wizard browser test.

**CW-18** Article and book drafts opened in Write, accepted edits, saved, reopened and previewed with an approved image. The cover remained editable. Verify physical print dimensions for a wizard-created book.

**CW-19** One brief produced seven editable variants. Revising a carousel preserved the post and article. Exercise failed creation, cancellation and retry across the whole campaign.

### 7. Preference learning without AI

| Story | Deliverable | State | Depends on | Acceptance criteria |
| --- | --- | --- | --- | --- |
| CW-20 | Learn from editorial choices | Review | CW-03, CW-06 | Use bounded local counts of accepted, edited and rejected choices to improve ranking by user and client. Show how repeated feedback changes future suggestions without changing approved text or training a model. |
| CW-21 | Give the author control | Done | CW-20 | Inspect, pause, reset or disable learning. Verify a reset restores neutral ranking. Keep preference data local, exclude prompt text from counters and retain the ability to choose a lower-ranked alternative. |

**CW-20** Bounded angle scores affected later ranking in isolated tests. Check feedback from edited and rejected suggestions after real workspace changes.

**CW-21** In both interface languages, selecting a lower-ranked headline survived promotion of a different angle, disabling feedback, resetting the weights and reopening the brief. With learning paused the counts stayed empty after approval. Run bash packaging/acceptance.sh wizard-ranking on an empty loopback profile.

### 8. Destinations, previews and scheduling

| Story | Deliverable | State | Depends on | Acceptance criteria |
| --- | --- | --- | --- | --- |
| CW-22 | Plan the destination | Review | CW-08, CW-16 | Choose a platform and intended use before handoff. Propose suitable dimensions, lengths and an accompanying caption. Keep account selection separate and warn before applying a size or content conversion. |
| CW-23 | Review the post as a reader | Review | CW-22 | Inspect a collapsed and expanded LinkedIn caption above the image, an Instagram layout and a video overlay. Check list formatting, accessibility descriptions and platform overrides. Keep article introductions separate from publication excerpts. |
| CW-24 | Choose export or scheduling | Backlog | CW-23 | Offer export, manual handoff or Planner. Confirm the exact destination, text, file, date and time zone before scheduling. Verify cancellation and retry without duplicate jobs. Opening a preview must never schedule or send. |

**CW-22** The browser saved LinkedIn projects and checked distinct LinkedIn and Facebook document introductions. Verify conversions and destination-specific budgets.

**CW-23** Article and book social previews retained their selected caption independently of the website excerpt. Check folding, list formatting, Instagram and video previews from the wizard.

### 9. Optional AI and device compatibility

| Story | Deliverable | State | Depends on | Acceptance criteria |
| --- | --- | --- | --- | --- |
| CW-25 | Choose a mode explicitly | Active | CW-10 | Default to No AI. Explain Local AI and Connected AI availability before selection. Switching modes preserves edits and locks. Never switch providers, start a download or send a request automatically. |
| CW-26 | Assess device capabilities | Active | CW-25 | Check the operating system, architecture, supported runtime, available memory, accelerator or VRAM, free storage and codecs where observable. Treat unknown values as unknown. Test low-memory, unsupported, offline and capable devices. Offer a clear explanation and a route back to No AI. |
| CW-27 | Evaluate optional local writing | Backlog | CW-26 | Test an author-installed text model such as Qwen via llama.cpp. Confirm model, licence, expected resource use and exact input. Verify offline operation, cancellation, removal, timeout and recovery. Keep model files out of the base installer. |
| CW-28 | Evaluate optional local visuals | Backlog | CW-26 | Trial compatible ComfyUI workflows for images and clips, including FLUX.1 Schnell and Wan candidates. Check model and output rights, resources, prompt disclosure, cancellation, preview and explicit import. Report an unavailable workflow without contacting another service. |
| CW-29 | Use a personal connected provider | Active | CW-26 | Require an approved provider and the user’s own authorised account. Review inputs, attachments, destination, data handling, cost and quota before each request. Block unpriced requests and pooled billing. Test disconnection, revocation and retry with fixtures. Keep keys out of projects, exports and logs. |

**CW-25** Seven mode tests cover the default offline choice, explicit consent and eligibility. These checks make no AI calls. The user-facing optional modes remain in development.

**CW-26** Local eligibility uses supplied compatibility and resource reports. The tests cover a CPU-only model, missing values, unsupported platforms, memory, storage, accelerator and codec requirements. Actual device probes are pending.

**CW-29** Simulated connected requests require an authorised personal account, available model, network, quota and approval for that exact request and price. No provider has been connected to Verso Agent.

### 10. Verification, release readiness and the Verso Agent interface

| Story | Deliverable | State | Depends on | Acceptance criteria |
| --- | --- | --- | --- | --- |
| CW-30 | Prove the offline path | Done | CW-08, CW-10, CW-16 | With external traffic blocked and no model configured, create a five-page school admissions carousel, keep a chosen word and closing action, reduce to 70 words and reopen for editing. Test another subject, an ambiguous brief and an impossible constraint. |
| CW-31 | Review every wizard screen | Review | CW-10 | Check each step, error, sheet, dialog and return path in English and French, light and dark themes, keyboard and touch, from narrow phones through desktop. Check focus return, readable labels and unclipped actions. Record browser and physical-device evidence separately. |
| CW-32 | Measure resource use | Review | CW-10, CW-17 | Measure startup, typing, rerolls, repeated use, idle memory and drag timing against the R5 control. Record OS and device, hold EW-041 targets unchanged, test cancellation and verify that closing the wizard releases previews. |
| CW-33 | Protect existing projects | Done | CW-12, CW-17, CW-18, CW-30 | Open existing R5 projects, create new wizard outputs in isolated profiles, save and reopen both. Verify previous files and schedules remain intact, no user assets enter the package and no AI dependency is needed for the offline release. |
| CW-34 | Expose Verso Agent as an independent module | Done | CW-01, CW-04, CW-08 | Export the reusable contract from frontend/src/verso-agent/index.ts. Exercise topic analysis, headline options, drafting and an invalid constraint from a separate caller. Run the contract test without a browser, editor, provider or model. |
| CW-35 | Provide a Verso Agent study guide | Done | CW-34 | Document the contract and implementation in docs/verso-agent.md. Walk through a complete request, its rules, ranking, constraints, revision and output. Reproduce the example and a failure case using the public entry point. |

**CW-30** External HTTP requests were blocked. The first 22 engine, campaign and outputs tests passed. The five-page school example retained the chosen word and locked action at 70 words or fewer and reopened with the approved caption. Website, unknown-topic and impossible-budget cases passed. Verified with the wizard browser test and the engine and campaign unit tests.

**CW-31** The wizard-fit browser test passed 180 combinations across five steps, English and French, light and dark themes. Article and book previews passed selected widths from 320 to 1,366 pixels. Physical-device and accessibility checks remain open.

**CW-32** The [R6 measurements](performance.md) include entry, typing, repeats, dictionary loading, cancellation and memory, with comparative R5 editor checks. Every wizard preview released its bitmap. Desktop edit latency and mobile minimum drag rate require follow-up. Physical device coverage remains open. Run the manual wizard-performance, performance, performance-home and performance-reopen suites per profile. Use wizard-lifecycle for the separate collection check.

**CW-33** A real R5 loopback binary wrote a project, an article draft and a scheduled manual post. The extracted R6 editor added a wizard carousel. A restart reopened both projects, with unchanged original database rows and image bytes. Both editions excluded account services and private company material. Run frontend/tests/r5-compat.mjs with the R5 and R6 server executables and verify both shipped file manifests.

**CW-34** Verso Agent v1 exposes analysis, explanations, alternatives, campaign transitions and drafting through one independent entry. The isolated consumer exercised ranking, rejection and revision without the editor. Run `node --test frontend/tests/wizard-contract.test.mjs`.

**CW-35** The [Verso Agent study guide](verso-agent.md) accompanies a standalone school admissions example. The control run explained the topic match, rewrote one section with its neighbour locked and rejected an impossible five-word limit. Run `node frontend/src/verso-agent/example.mjs`.

### 11. English and French dictionaries and writing tools

| Story | Deliverable | State | Depends on | Acceptance criteria |
| --- | --- | --- | --- | --- |
| CW-36 | Clear both dictionaries for distribution | Review | — | Select free English and French dictionaries with redistribution terms compatible with Verso. Record upstream versions, sources, modifications, licences and credits. Verify required notices and source materials in each distributed package. |
| CW-37 | Share offline word lists | Review | CW-36 | Use one versioned resource per language across the writing tools and Verso Agent. Load only the needed data. Test accents, apostrophes, hyphens, case, switching languages and missing files. Measure startup, lookup time and memory on a modest device. |
| CW-38 | Check spelling in rich text | Review | CW-37 | Mark suspected misspellings in Write, articles and books. Offer keyboard and touch suggestions. Replace only the chosen occurrence on explicit approval. Preserve nearby styling, selections and paragraph breaks. Verify undo, save and reopen. |
| CW-39 | Check other writing surfaces | Review | CW-37 | Inventory all author-facing text fields, including wizard inputs, titles, generated drafts, canvas text, video captions and publishing copy. Use the document language. Verify suggestion, ignore, manual correction and cancellation. Never silently rewrite or regenerate approved text. |
| CW-40 | Keep a private workspace dictionary | Done | CW-37 | Let the author add, inspect and remove names and specialist terms, choose language and disable checking. Isolate preferences and exceptions by workspace. Test switch, sign-out, reset and unavailable storage. Keep private words and document text out of provider requests and default exports. |
| CW-41 | Use a bilingual word bank for sentences | Done | CW-34, CW-37 | Let Verso Agent draw on approved English and French vocabulary for sentence patterns. Check context, language and editorial role before choosing a word. Test deterministic alternatives, unchanged locked wording, preserved facts and a safe fallback for an unknown term. |
| CW-42 | Add separate inflection and grammar rules | Done | CW-38, CW-39, CW-41 | Evaluate plurals, verb forms, French gender and agreement with independent language fixtures. Keep spelling, inflection and grammar findings distinct. Explain each suggestion and leave changes to the author. Check ambiguous and already-correct sentences. |
| CW-43 | Choose rules by editorial context | Done | CW-41, CW-42 | Use the audience, purpose, language, register, format and text role to select relevant rules. Distinguish headline fragments, prose, spoken lines and labels. Test ambiguous audiences, brand vocabulary and a safe fallback. |
| CW-44 | Compare open grammar and style resources | Done | CW-34 | Separate bilingual sentence formation, proofreading and editorial context. Record the sources, licence questions, local results and next integration decision without shipping an optional library. |
| CW-45 | Verify grammar at editing speed | Active | CW-42, CW-43, CW-44 | Evaluate broader local proofreading against curated English and French text. Measure cold start, peak memory, per-edit latency and false positives across supported devices. Invalidate stale results and exercise opt-out, corrections and undo on each writing surface. Verify component redistribution terms before bundling. |

**CW-36** The built app served matching licence notices and a source archive with US English, British English and French dictionaries, affix rules, licences and package metadata. The expanded French source matched every indexed spelling. Check each installer on a separate machine before distribution.

**CW-37** The offline indexes contained 124,339 English and 450,038 French entries. Both US and British spellings passed. The wizard loaded the dictionary on request, recovered from a missing index without changing the draft and corrected “l’ecole” to “l’école” after switching to French. Low-resource device measurements remain open.

**CW-38** Article and book corrections kept the replacement selected. Undo and redo worked. The replacement text, original link target and bold styling survived save and reopen. Write returned focus to the corrected project headline. Verify touch interaction on a physical device and reopening Write after correction.

**CW-39** F7 opened spelling suggestions in the wizard. The panel fit a 320 × 568 browser viewport. Publish corrected the current paragraph, left an earlier typo unchanged, preserved bold text and supported undo. Canvas text, video captions and the remaining writing surfaces still need individual checks.

**CW-40** Settings → Writing supports adding, searching, correcting, forgetting and clearing terms per language. Checking can be switched off. Tests verified reset, workspace separation, sign-out, storage failures and exclusion from synced preferences. Saved words are outside the document and provider payloads. Run vocabulary.test.mjs and the vocabulary, spelling, spelling-rich, grammar-context, preferences and organisations browser suites.

**CW-41** Verso Agent produced three closing lines per set across 84 combinations of language, topic, purpose and seed using the packaged word lists. Tests covered an unfamiliar topic, rejected missing forms and preserved facts. Requesting alternatives left the existing closing line intact until the author selected a replacement. Run `node --test frontend/tests/wizard-spelling.test.mjs` and the `spelling` browser check.

**CW-42** The bilingual test set checks 53 corrections, their corrected versions and 40 controls. It distinguishes inflection, grammar, style and dictionary findings. The wizard, captions and F7 tests exercise approval, dismissal and undo, including bold text in articles and books. The rules cover a bounded vocabulary. Run `node --test frontend/tests/wizard-grammar.test.mjs` and the `grammar-context`, `spelling` and `spelling-rich` browser suites.

**CW-43** A context key combines language, reader, purpose, register, format, text role and optional destination. Tests cover a mixed audience, protected words, formal phrasing, spoken copy, excluded fragments and a LinkedIn carousel direction that disappears on Instagram. Changing the tone clears outdated suggestions. Run `node --test frontend/tests/wizard-{grammar,reference}.test.mjs` and the `grammar-context` browser suite.

**CW-44** The [writing reference](writing-reference.md) covers six projects and the isolated jsRealB 5.6.0 experiment. The 16 synthetic cases ran locally. The external package is excluded from the product. Run the documented optional benchmark with the independently obtained 5.6.0 file.

**CW-45** The [writing reference](writing-reference.md) records a larger bilingual grammar corpus and host timings. On Linux x64 a 15,000-character English sample took 5.25 ms at p95 and the French one took 3.90 ms. The interactive editor was checked separately. Broader device and independent error-rate evaluation remain open. Run node --expose-gc frontend/experiments/grammar.mjs, wizard-auxiliaries.test.mjs, grammar-context and wizard-performance.

## Repeating the checks

From the repository root, run `node --test frontend/tests/wizard-*.test.mjs` for the current suites. After building the editor and local server, run `bash packaging/acceptance.sh wizard wizard-documents wizard-fit wizard-lifecycle spelling spelling-rich grammar-context` with a disposable workspace. The browser checks cover visual formats, long documents, responsive layouts, draft recovery, both dictionaries and rich text corrections.

## Updating the board

Edit `wizardSprint` in [backlog.json](backlog.json). Record `evidence` for Review, Blocked and Done. For Done, add the repeatable check in `verification`. Run `python3 packaging/scrum.py --wizard` to refresh this report and its counts. Run `python3 packaging/scrum.py --check` to verify all tracks.
