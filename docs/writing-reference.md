# Grammar and writing context for Verso Agent

28 December 2026 · Private development notes

## Try the current rules

**New content → Content wizard → Drafts** offers a suggestion for some clear subject–verb mismatches. For example, type “Les écoles vérifie les nouvelles demandes.” in a post paragraph. Choosing “vérifient” changes just that occurrence. The paragraph locks and the previous draft can be restored. **Keep original** leaves the text untouched. Use **Next suggestion** to review the other findings. Clear **Writing suggestions** to pause live checks for this session. In a paragraph, F7 opens a manual review with separate spelling and agreement controls.

The same brief can require very different endings. Use “School admissions” as the subject. Change the audience and request a closing line in Formats.

| Reader | English suggestion | French suggestion |
| --- | --- | --- |
| Parents | Check your application before sending it. | Vérifiez votre dossier avant de le transmettre. |
| Admissions staff | Check the application before contacting the family. | Vérifiez le dossier avant de contacter la famille. |

When no reader category matches, the agent uses the topic’s neutral wording. It never turns a person’s name into a guessed role. The current reader rules cover a small set of explicit labels.

## How to examine the contract

The [reference module](../frontend/src/verso-agent/reference.ts) is behind the same [public contract](../frontend/src/verso-agent/contract.ts) as the rest of the agent.

```js
import { versoAgent as agent } from './frontend/src/verso-agent/index.ts'

const brief = { ...agent.start('fr').brief, topic: 'Inscriptions scolaires', audience: 'Parents' }
const plan = agent.context(brief, 'post', 'paragraph')
const findings = agent.reviewSentence('Les écoles vérifie les nouvelles demandes.', plan)
console.log(plan.rule, findings)
```

The plan records language, format, text role, reader, register, purpose and optionally the destination. Pass the current destination as the fourth argument to `context`. Pass a list of terms to protect as the third argument to `reviewSentence`. The host supplies saved vocabulary for the current workspace and language.

## How the rules work

1. [Inflection tables](../frontend/src/verso-agent/inflection.ts) group approved word forms by number, person, gender and tense. A surface form points back to its paradigm. English includes irregular plurals and auxiliary forms. French includes selected present, imperfect and future forms.
2. [Grammar](../frontend/src/verso-agent/grammar.ts) masks links, quoted passages and code. It identifies a limited set of subjects at sentence boundaries and looks up compatible forms. French adjective checks require known gender. The rule for “Les écoles était ouvertes” proposes “étaient” and keeps the imperfect tense.
3. [Editorial context](../frontend/src/verso-agent/reference.ts) distinguishes a caption from a heading, label or spoken line. A mixed audience falls back to neutral wording. With a LinkedIn carousel, “Swipe left” can become “Go to the next page”. This advice disappears on Instagram. Style changes stay optional.
4. [Sentence construction](../frontend/src/verso-agent/sentences.ts) picks a verb and object for the reader, purpose and topic. It validates the finished words against the local dictionary. A formal family guide can start with “Veuillez vérifier votre dossier”. Declining the topic match disables topic-specific wording.
5. The editor displays non-overlapping UTF-16 offsets, source text, category, suggestion and explanation. It rechecks changed text and replaces only the accepted span. Rich text uses the editor’s history. Captions have their own undo control.

## Screen review 03 · language and context

The [new clause fixtures](../frontend/tests/wizard-clauses.test.mjs) exercise questions, modifiers, negative statements, grammatical agreement, dialogue and protected text. For example, the English question “Why do the editor keeps this version?” needs two changes, to “Why does the editor keep this version?” An accented name or a quoted exception should not shift the replacement range. Check ranges against the original UTF-16 string.

The offline sentence bank now uses alternative actions tied to reader roles. The browser checked 1,800 sets per language against the shipped 124,339 English and 450,038 French forms. Each language produced 396 distinct lines. This is coverage of a controlled word bank. It is not an accuracy estimate for free-form prose.

On Linux x64, Node 24.24.0, the integration run imported the module in 101.36 ms. The first call took 7.63 ms. Peak process RSS was 110,836 KiB and the retained heap delta after collection was 6,138 KiB. The 3,000 short inputs per language had p95 values of 0.031 ms in English and 0.023 ms in French. The 250 longer inputs per language measured 2.358 ms p95 for 14,952 English characters and 14.354 ms for 14,994 French characters. Three subsequent long-input runs gave English p95 values of 2.260, 2.238 and 1.970 ms and French p95 values of 2.132, 2.157 and 9.848 ms. The long French tail varied across runs. These are isolated engine calls. Continue testing longer French passages and real device latency before CW-45 is complete.

## R6 editorial rules

The English table now covers 172 noun pairs and the French table covers 211. The [additional test corpus](../frontend/tests/wizard-auxiliaries.test.mjs) exercises auxiliaries, participles, elision, article choice, questions and subject agreement. For example, “They have went home.” becomes “They have gone home.” The editor proposes changes one at a time. A quotation, a proper name and a word with more than one possible grammatical role need different treatment. Cases outside the supported patterns can pass without comment.

Each language has 900 closing-line tests using the actual packaged dictionary, combining nine topics and an unknown control with five audience inputs, three purposes, three registers and two seeds. They produce 170 distinct lines in each language. The checks require all three alternatives and reject any output that the same grammar engine flags. This tests consistency. Measuring accuracy on unfamiliar prose still needs an independent corpus.

## R6 engine measurements

Linux x64 and Node 24.24.0. Import took 117.2 ms. The first check took 7.03 ms. The process peaked at 111,316 KiB RSS. Heap change after collection was 5,708 KiB including the harness.

| Language | Characters | Calls | Median | 95th percentile |
| --- | ---: | ---: | ---: | ---: |
| English | 84 | 3,000 | 0.013 ms | 0.083 ms |
| French | 98 | 3,000 | 0.013 ms | 0.037 ms |
| English | 14,952 | 250 | 2.320 ms | 5.246 ms |
| French | 14,994 | 250 | 1.805 ms | 3.901 ms |

Run `node --expose-gc frontend/experiments/grammar.mjs` to repeat this isolated measurement. See [the performance record](performance.md) for the interactive measurements.

## Previous measurements

Run `node --expose-gc frontend/experiments/grammar.mjs` on Node 24. The following run used Linux x64 and Node 24.24.0. The timer covers the rule engine in isolation. Plain TypeScript import took 107 ms and the first check took 10.7 ms.

| Language | Characters | Timed calls | Median | 95th percentile |
| --- | ---: | ---: | ---: | ---: |
| English | 84 | 3,000 | 0.017 ms | 0.052 ms |
| French | 98 | 3,000 | 0.021 ms | 0.045 ms |
| English | 14,952 | 250 | 3.223 ms | 5.197 ms |
| French | 14,994 | 250 | 2.690 ms | 3.773 ms |

The Node process peaked at 107,400 KiB RSS. The measured heap difference after garbage collection was 5,187 KiB, including imports, the TypeScript loader and test harness. These synthetic results exclude rendering and the spellchecking dictionaries. The [fixtures](../frontend/tests/wizard-grammar.test.mjs) cover 53 corrections, their corrected versions and 40 unchanged examples. No extra suggestions appeared on those controls. This measures only the curated cases.

**Limits.** A paragraph over 16,000 UTF-16 units is skipped. The vocabulary is deliberately bounded. A novel construction, ambiguous noun, quoted passage or unfamiliar name may lead to a missed or incorrect suggestion. The agent cannot validate facts or infer an organisation’s vocabulary. The author decides whether to accept each change. Long-duration memory and input latency on other devices still need testing.

## Open resources to evaluate

| Resource | What it supplies | Integration decision |
| --- | --- | --- |
| [jsRealB](https://github.com/rali-udem/jsRealB/blob/master/Architecture/README.md) | English and French sentences from a structured subject, verb and object. The caller specifies the message. | Strong candidate for bilingual generation. Tested outside the app only. Confirm bundled code and data terms before any redistribution. |
| [LanguageTool core](https://github.com/languagetool-org/languagetool) and [rule documentation](https://dev.languagetool.org/development-overview.html) | Existing English and French proofreading rules, including XML patterns. The core is LGPL 2.1 or later. | Evaluate as an optional local process. Measure start-up, memory and false positives. Keep the device-only workflow independent of a public API. |
| [Vale](https://vale.sh/press) and [scopes](https://docs.vale.sh/topics/scopes) | Offline editorial checks for specific parts of a text. Its MIT engine can enforce a chosen guide. | Good model for separate heading, caption, body and brand rules. Evaluate each third-party style’s licence individually. A workspace still needs its own reader and editorial policies. |
| [Grammalecte](https://www.grammalecte.net/) | French grammar and typography with editing support. | Compare French agreement and punctuation against the same approved examples. Its full grammar engine is separate from the French dictionary already included in Verso. |
| [Harper](https://github.com/Automattic/harper) | English-only offline proofreading. | Compare if there is a need for a smaller English-specific checker. |
| [RosaeNLG](https://github.com/RosaeNLG/rosaenlg) | Multilingual rule-based templates. | Useful examples of variation and agreement. The project was archived in March 2026. Avoid taking it as a new runtime dependency. |

[The jsRealB package metadata](https://github.com/rali-udem/jsRealB/blob/master/package.json) names ISC. The [repository guide](https://github.com/rali-udem/jsRealB/blob/master/README.md) describes separate source and lexical data licences, and the release bundle includes both. The licensing paragraph also names another project. Keep this experiment external until the rights and notice requirements for the exact version are reconciled. No jsRealB code, rule table or lexicon has been copied to Verso.

## Repeat the measurements

Run the first command for the built-in reference. The second command is optional and requires a separately obtained, trusted jsRealB 5.6.0 file. The benchmark never installs packages. It uses synthetic sentences about school applications.

```sh
node frontend/experiments/writing-reference.mjs
node --expose-gc frontend/experiments/writing-reference.mjs /path/to/jsRealB.js
```

On this Linux test host using Node 24, the local reference checked 10,000 short clauses after warm-up. The 95th percentile was below 0.02 ms in the recorded runs. The jsRealB experiment took about 0.27 seconds to import and retained roughly 18 MiB of additional JavaScript heap after initial use. Sixteen combinations covered two languages, two numbers, statements, questions, negatives and future tense. Across 4,000 repeated generations per run the 95th percentile was below 0.2 ms. The two timing loops perform different tasks. They describe short warm examples only. They cannot predict end-to-end latency or linguistic accuracy on an owner’s machine.

For a production adapter, select the role before constructing the sentence. Load optional resources in a worker, check only changed passages, cancel stale requests, index by language and grammatical features, and invalidate results on audience or style changes. Cache rules and morphology without storing private text. Evaluate real writing with negative examples such as headings, URLs, short labels, quotations and mixed-language expressions. Require a separate author action to accept an edit.
