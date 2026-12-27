# Grammar and writing context for Verso Agent

27 December 2026 · Private development notes

## Try the current rules

**New content → Content wizard → Drafts** offers a suggestion for some clear subject–verb mismatches. For example, type “Les écoles vérifie les nouvelles demandes.” in a post paragraph. Choosing “vérifient” changes just that occurrence. The paragraph locks and the previous draft can be restored. **Keep original** leaves the text untouched. The F7 dictionary remains a separate current-paragraph tool.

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

The plan records language, format, location, reader, register and purpose. A short label in a diagram or an intentionally incomplete headline is exempt from paragraph agreement checks. A video paragraph is identified as spoken copy. Its full speech-specific checks remain future work.

Subject and verb tables are indexed once per language. An edit checks the changed paragraph against the applicable table. The returned finding contains a rule identifier, the original spelling, a suggestion, a short explanation and UTF-16 offsets into the exact source. Persist only a correction the author accepts. Recompute findings after any edit. No submitted text is sent to a provider.

**Limits.** This first reference recognises selected present-tense pairs with a simple subject at a sentence boundary. It cannot identify every name, quotation, noun used as a verb or complex construction. It can miss an error or flag correct wording. It does not check a whole book, establish facts, infer a brand’s preferred vocabulary or perform general French gender agreement. The user controls each replacement.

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
