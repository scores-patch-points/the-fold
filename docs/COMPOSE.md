# COMPOSE: writing an artifact with no language model

Design, 2026-11-30. No code was changed.

**Read from** local checkouts, nothing fetched. Zenodotus `50bd0a95` (behind the cached `origin/main` `4dc4af4a`; the newer commits were not read and, by file name, touch no organ or chat file) plus uncommitted chat files, edited during the read, so line numbers hold only as of then. penelope `7980f2c`, janus `a4d87f4`, pharos `cf675cd`, `~/Documents/janus` `85e8f82`. This repo `c58e76c`, branch `model-less`.

**"Ran"** means a probe on 2026-11-30 with hand-made inputs (exploratory, not a benchmark), with network and outside writes blocked and the pharos gate off. Not every organ was read. "Missing" means not found in the files read and the name searches.

**Where things live.** The model-less chat is `nexus/the-fold/bin/chat.mjs`, which starts `Zenodotus/native/chat/server.mjs`. This file sits in the older browser-chat repo. New code belongs in penelope, which owns generation. The draft's gate wording also appears in `nexus/the-fold/AGENT-PROMPT.md` and `SUBAGENTS.md` (untracked); they need the same corrections.

## 1. Verdict

1. **The draft misses the sentence builder that exists.** `pinax.js` (stored bytes), `prose-laws.js` (typed segments and checks) and `cube-telling.js` `realizer` already build addressed sentences with no model. Repo tests ran and passed: `callimachus` 16, `cube-telling` 8, `pinax` 18. Build on these, not on `derive-say`.
2. **`derive-say` is not safe to generalize.** It reported no refusal and said false things (gates 3 to 5).
3. **Nothing takes a tree of voids and fills it.** The tree walker, slot filling, and the identity, premise, licence and conflict gates are the real work.
4. **Synonyms are out.** `verb-equivalents` needs an embedder, which is off. A swapped verb is also a new claim.
5. **First version:** verbatim quotes, framed giver facts, typed gaps. No derivation, no joining of units.

## 2. What can be called today

`Z` is `nexus/Zenodotus/native`, `P` is `nexus/penelope/organs`.

### Sentences, sources, checks

| Export | One-line example and result | Use here |
|---|---|---|
| `Z/organs/pinax.js` `makePinax`, `makeSpan`, `quoteOf` | `makeSpan(rec,"text",0,32)` ran: `px_7a63…/text@7a6391a3ec91#b0-32`; `quoteOf` ignored a supplied quote | **Use**: stored sources, one address |
| `Z/organs/prose-laws.js` `seg`, `sentence`, `lintSentence`, `verifyWords` | `lintSentence(s)` ran: "because" in a frame is refused (PL9) | **Use**: segments `source`, `frame`, `value` |
| `Z/organs/cube-telling.js` `realizer` | `await realizer(rec0,{slice,grammar})(prop)`, with a new `born_on` frame, ran: "Leo Tolstoy was born on 9 September 1828." | **Use**: sentence or typed refusal |
| `Z/adapters/text/telling-grammar.en.js` `wordsOf`, default grammar | `FRAME_WORDS`: the words each construction may write (read) | **Use**: frames as declared code |
| `Z/organs/cube-telling.js` `cubeTelling`; `callimachus.js` `readCorpus`, `dossier` | `cubeTelling(record,{slice,interp})`: cells voiced, silent, gap or desert (tests ran) | Tells a web research record; takes no void tree |
| `Z/organs/claim-realize.js` `claimFromSentence`, `omissionLedger`, `realizeClaim` | `omissionLedger(claim,ranges)` ran: refuses a dropped "never". `realizeClaim` (passive, "According to") not run; its test did not load, `native/priors` is absent | Best omission gate |
| `Z/the-fold/composition-gate.js` `composeShipment` | Ran: ships "Tolstoy visited America." as `verbatim` from "It is false that Tolstoy visited America." | **Do not use**: filters a draft by substring |
| `P/say-eot.mjs` `compose`, `write` | `write(await recordOf(rows),await loadWriter("eng"))` ran | Clause writer with no licence check |
| `Z/kernel/eot-realize.js` `realizeRecord` | Used by `say-eot`; falls back to regular English endings (read) | Later |

### Voids

| Export | One-line example and result | Use here |
|---|---|---|
| `Z/organs/void-holarchy.js` `voidHolarchy` | `voidHolarchy({modality:"text",fieldsByLevel:{whole:{slot:"a note"}}})` ran: document, section, paragraph, sentence, all under-specified; `terminal:"clause"` | Nine field names. One void per level, not a tree |
| `Z/organs/void-satisfaction.js` `satisfyVoid` | `satisfyVoid({void:{slot:"a short note on Leo Tolstoy",cardinality:3},fillers:[a,b]})` ran: `DEF under_filled` | Counting only (below) |
| `Z/the-fold/void-spec.js` `declareVoidSpec` | `declareVoidSpec({task:"Write a short paragraph about Leo Tolstoy"})` ran: a topic, four under-specified levels, no slots | A start on request to void; the chat does not call it |
| `Z/organs/void-hunt.js` `voidOfQuestion`, `huntVoid` | `huntVoid(voidOfQuestion(rows),{sources,read,split})`. Not run | One slot from one question; typed hunt gaps |
| `Z/organs/hora.js` `makeHora` | `makeHora({ask,…}).build(whole)`. Not run | Walks parts, but `ask` is a model |

`satisfyVoid` is not a truth gate. All four ran:

- "Tolstoy was born on Mars." passes with no `grounded` function (the default).
- "Napoleon was born in 1769." is rejected as meta text: the pattern `n\/?a` matches "Na" (line 25).
- "He wrote War and Peace." is rejected: no word shared with "Leo Tolstoy".
- "Leo ate a sandwich." passes for "Leo Tolstoy".

### Reasoning, givers, record

| Export | One-line example and result | Use here |
|---|---|---|
| `P/derive-say.mjs` `deriveSay` | `deriveSay({sentences:["Adams succeeded Washington.","Jefferson succeeded Adams."],relation:"succeed",giver:"probe"})` ran: "Jefferson succeeded Washington." | Not before gates 3 to 5 |
| `P/converse.mjs` `openConversation`, `judge` | `(await openConversation({})).turn(text,{acts})` ran: product `jefferson\|succeed\|washington` | Verdicts stated, follows, denied, both, none |
| `Z/organs/derivation.js` `makeDerivation`; `interpretation/declarations.js` `promote` | Ran through `derive-say` | Closure of one relation; withdrawal |
| `~/Documents/janus/native/organs/reasoning-spiral.js` `reasoningAt` | Ran: witness `thread#0-33` accepted, `sent:0#b0-5` refused | Claim standing. Absent from `nexus/janus`; by its lookup order the chat falls back here |
| `~/Documents/janus/native/organs/abduction.js` `explain` | `explain(theory,observation)`: every minimal missing premise (read) | Later: hypotheses from declared rules |
| `Z/organs/universe.js` `universeOf` | `universeOf({medium:{kind:"prose"},sources,stipulations})` (read) | Names counterfactual and stipulated builds |
| `Z/chat/givens.mjs` `factQuestion`, `answerFact`, `kept`, `sayDate` | `answerFact(q,{getJson:canned})` ran: "The capital of Australia is Canberra." | Giver lookup; its own templates |
| `Z/chat/corpus.mjs` `makeCorpus().recall` | `recall("Aristotle",{limit:2})`: passages at `path#bA-B`. Not run | Quotable passages |
| `Z/chat/memory.mjs`, `where.mjs` `makeProjection` | `makeProjection().apply(entry)`. Not run | Conversation record |
| `Z/chat/condense.mjs` `condense` | `condense(rows,{read})` ran: drops bracketed text | Do not use in composed text |
| `Z/organs/verb-equivalents.js` `standsIn` | Ran. `makeVerbEquivalence({})` throws: no embedder | Off |
| `nexus/pharos/lib/pharos.mjs` `weave`, `putBlob`; `P/weave-mark.mjs` `weaveMark` | `weaveMark({by,log,kind,cell,addr,body,witness})`. Not run (writes) | Trail |
| `nexus/pharos/gu/lib/senses.mjs` `oracle` | Returns `status:"coherence_only"` (read) | A label. It refuses nothing |

`converse` did better than `derive-say` (one run each; sentences opened with "Yesterday", "Later" or "Earlier"). It kept John Adams and George Bush apart and did not use a "never" sentence as a premise. It did record an "almost" sentence as a premise. It answered `none` to "Who succeeded Washington?" while holding `jefferson|succeed|george washington`. It also tried HTTP to `127.0.0.1:11450` (blocked).

Not read: `workspace/khora-chat` `delclose.mjs`. Its header says it adds events the record does not hold, so its output may never fill a fact slot.

## 3. Assumed by the draft, but missing or partial

| Needed | State today |
|---|---|
| `compose(voidTree)`, a tree with slots, a walker | Missing. The name `compose` is used for other things in `say-eot.mjs`, `gu/lib/research.mjs`, `janus/spine/syn.mjs` |
| Request to filled-in tree | Partial: `declareVoidSpec` has no slots. The chat answers an unsupported request with `act_not_possible` |
| One identity across sources | `derive-say` joins on the head word of a name ("john"); `givens.mjs` takes the first search hit that has the property |
| A relation licence registry | Missing. Any non-empty string counts as a giver |
| Giver replies stored as pinned bytes | `pinax.js` can; `givens.mjs` does not. A Wikidata cite's "quote" is assembled by the chat |
| One address format | Four: `thread#from-to`, `path#bA-B`, `sent:i#bA-B` (one call only), `px_…/text@hash#bA-B`. Use the last |
| Record-against-giver conflict check | Missing. Callimachus compares exact same claims across web pages only |
| Which claims vary with time | One special case for population and quantities |
| Check of computed values | Missing. The realizer accepted "1 April 3000" (ran) |
| Per-claim stipulation | Missing in chat and spiral; `universe.js` works per build |
| Licensed connectives | Missing. PL9 refuses "because" by an English word pattern; ", so " passes (ran) |
| Register, paraphrase | No register change. A few English rewordings in `claim-realize.js` |

## 4. The refined rule

**An artifact is a declared tree of slots. A slot shows only (a) a whole sentence of a stored source, verbatim, or (b) a declared construction around spans and recomputable values from stored bytes. Otherwise it shows a typed gap.**

- The tree is **input**, written by hand in version 1.
- Read **every** source a slot lists, then decide. "First source wins" hides contradictions.
- Join only on a declared id, never on a name.
- Order is tree order. Nothing is written between units. No cross-unit pronouns, no synonyms.
- The nine operators are void fields and log cell labels, not composing functions. In the log, penelope writes DEF, EVA, REC.
- Derivation is version 2, behind gates 3 to 5.

## 5. Interface

New file `penelope/organs/compose-void.mjs`:

```
compose(voidTree, deps) -> Promise<Composed>
deps = {
  load(recordDecl) -> {raw, text},                  // stored bytes; compose makes the pinax
  rows(text, lang) -> rows | null,                  // khora's reader
  givers: { name: { fact({subject, ask}) -> {candidates:[{record, bytes}]} | {gap} } },
  grammar,                                          // telling-grammar shape: constructions, frameWords, finish
  registry: { properties, identities, licences },   // declared files; hashes go in the output
  now: "ISO date",
  mark: null | (entry) -> {ok, id}                  // null writes nothing
}
```

Same inputs give the same bytes out. Bad input returns a gap; only missing `deps` throws. Version 1 searches only the records and givers a slot lists. A record fact slot scans for sentences whose predicate and arguments match `ask`.

### Input

Level is `whole`, `part`, `subpart` or `subsubpart` (document, section, paragraph, sentence). A clause is not a level. `cardinality` equals the node's slots plus children.

```json
{"schema":"ComposeVoid@1","id":"tolstoy-note","lang":"eng",
 "records":[{"id":"rec","path":"record.txt","sha256":"<hex>"}],
 "root":{"id":"n0","level":"subpart",
  "void":{"slot":"a short note on Leo Tolstoy","cardinality":3},
  "slots":[
   {"id":"s1","kind":"quote","record":"rec","bytes":[0,32]},
   {"id":"s2","kind":"fact","subject":{"id":"Q7243"},"ask":{"property":"P569"},
    "sources":["wikidata"],"construction":"born_on"},
   {"id":"s3","kind":"fact","subject":{"id":"Q7243"},
    "ask":{"lemma":"visit","object":"America","want":"year"},
    "sources":["rec"],"construction":"visited_in"}],
  "children":[]}}
```

The registry's `identities` file must say that "Leo Tolstoy" in `rec` is `Q7243`.

### Output

```json
{"schema":"Composed@1","tree":"tolstoy-note","treeSha256":"<hex>","status":"partial",
 "text":"“Leo Tolstoy wrote War and Peace.” [1] Leo Tolstoy was born on 9 September 1828. [2] [gap s3]",
 "units":[{"slot":"s2","standing":"given","text":"Leo Tolstoy was born on 9 September 1828.",
   "segments":[{"kind":"source","t":"Leo Tolstoy","address":"px_…/text@…#bA-B"},
               {"kind":"frame","t":" was born on "},
               {"kind":"value","t":"9 September 1828","from":"px_…/text@…#bC-D","format":"sayDate","cldr":true},
               {"kind":"frame","t":"."}],
   "sources":[{"giver":"Wikidata","id":"Q7243 P569","retrieved":"<ISO>","licence":"CC0 1.0"}],
   "gates":{"grounding":"pass","identity":"pass","consistency":"pass","date":"not_time_varying"}}],
 "refusals":[{"slot":"s3","gate":"premise","type":"premise_negated","address":"px_…/text@…#b33-67"}],
 "gaps":[{"slot":"s3","type":"all_candidates_refused",
   "test":{"claim":{"subject":"Q7243","lemma":"visit","object":"America","want":"year"},
           "look":"an affirmed, unqualified, dated sentence in a listed source",
           "read":["rec"],"not_asked":["wikidata"],
           "falsified_if":"every listed source is read and none has one"}}],
 "nodes":[{"id":"n0","declared":3,"filled":2,"ok":false}],
 "marks":[]}
```

(One of the two units is shown.)

- `status`: `complete`, `partial`, `refused`. `standing`: `quoted`, `given`; later `derived`, `stipulated`.
- A **refusal** is a candidate a gate stopped. It is never shown as text.
- A **gap** is an unfilled slot. Types are closed: `bad_void`, `unknown_slot_kind`, `no_codec`, `no_source`, `giver_unreachable`, `nothing_found`, `all_candidates_refused`, `referent_ambiguous`, `source_conflict`, `undated`, `no_construction`.
- The gap's `test` replaces "testable hypothesis": the slot restated, with what was and was not read. Nothing is guessed.

## 6. Gates

| # | Passes only if | Must refuse this | Today |
|---|---|---|---|
| 1 Shape | Every node has a slot text and a matching count; kinds are known | A node with no cardinality | `satisfyVoid` takes any count (read) |
| 2 Grounding | Spans re-read from stored bytes; values re-format from their bytes | A `value` "1 April 3000" over bytes saying 1828 → `not_grounded` | Realizer refuses an unresolved address (PL13) but accepts the value (ran) |
| 3 Identity | Joined ends share a declared id | "John Adams succeeded George Washington." + "George Bush succeeded Ronald Reagan." → `no_referent_bridge` | Ran: `derive-say` says "John Adams succeeded Ronald Reagan." |
| 4 Premise | Main clause, affirmed, not hedged, reported, conditional or asked | "Adams never succeeded Washington." + "Jefferson succeeded Adams." → `premise_negated` | Ran: says "Jefferson succeeded Washington.", `omitted: []`. Same for "almost", "reportedly" |
| 5 Licence | Relation and shape are in the registry with giver, scope and hash | Giver `"x"` on "defeat" → `no_licence` | Ran: "Brazil defeated Chile." + "Chile defeated Peru." says "Brazil defeated Peru." |
| 6 Consistency | All listed sources read; a single-valued property has one value | Record says born 1830, giver says 1828 → `source_conflict`, both addresses shown | Not built (constructed case) |
| 7 Date | A time-varying value prints its date. A property not in the table counts as time-varying | A population with no point in time → `undated` | `answerFact` states it undated (read) |
| 8 One proposition | A construction's slots come from one source statement; the reader recovers every argument | "Curie discovered polonium." + "Edison invented the phonograph." recombined → `mixed_premises` | Ran: `say-eot` writes "Curie invented the phonograph."; with "Marie Curie" it writes "Invented the phonograph." |
| 9 Whole quote | A quote is a whole source sentence; nothing dropped | "Tolstoy visited America." cut from "It is false that…" → `omission` | Ran: `composeShipment` ships it. `condense` cuts "(according to the 1930 classification only)" |
| 10 Arrangement | Only the construction's words are frame words; nothing between units | "Tolstoy left home, so he died." → `unlicensed_connective` | PL14 refuses undeclared words; PL9 misses ", so " (both ran) |
| 11 Wall | Composed entries are never a source. A stipulation, and all resting on it, is marked `coherence_only` | A fact slot filled from "Suppose Napoleon won at Waterloo." → `coherence_only` | `derivation.js` walls witnesses only; `oracle()` only labels |

Also in `derive-say`, `omitted` covers one premise only (line 217): with two dated premises it listed one date.

## 7. First artifact: a cited paragraph with one slot that cannot be filled

Paths start at `nexus/penelope/`.

1. `eval/compose-v1/record.txt`: two lines, marked synthetic: "Leo Tolstoy wrote War and Peace." and "Leo Tolstoy never visited America." (Ran: the reader parses both; the second reads as negated.)
2. `eval/compose-v1/wikidata-Q7243.json`: a small hand-written reply, marked synthetic. A live fetch needs the owner's yes.
3. `eval/compose-v1/void.json`, `identities.json`, `properties.json`: the tree and tables.
4. `eval/compose-v1/expected.json`, written **before** the code: two units; `s3` is a gap; no visit year appears.
5. `organs/compose-grammar.eng.mjs`: the telling grammar plus `born_on` and `visited_in`, frame words from `wordsOf`. Mark formatted dates `cldr:true`, or the number law flags "9" (PL4, ran).
6. `organs/compose-void.test.mjs`: the expected output and the cases for gates 1, 2, 4, 6, 7, 9, 10. Gate off, temporary pharos, `fetch` throws.
7. `organs/compose-gates.mjs`: pure functions. Reuse `claimFromSentence` and `omissionLedger`. Judge by UD marks, not word lists; refuse any adverb or modal on a premise.
8. `organs/compose-void.mjs`: load records with `makePinax`, walk, fill, gate, build with `realizer({sources:[],entities:[]},{slice,grammar})`. Reuse `kept` and `sayDate` from `givens.mjs`. Use only the count (`DEF`) result of `satisfyVoid`.
9. `organs/compose-weave.mjs`: `compose-void` (DEF·Ground), `compose-unit` (EVA·Figure), `compose-say` (REC·Pattern) through `weaveMark`. `of` takes entry ids; byte addresses go in the body. Test in a temporary log.
10. Later: a `derive` slot, once gates 3 and 5 are green; request to tree; a chat door in `Z/chat/doors.mjs`, agreed with whoever is editing the chat.

## 8. Falsifiers

The design is wrong or unbuilt if any of these happens.

1. A shown byte is not a source span, a re-formattable value or a declared frame word or mark.
2. Slot `s3` shows any value.
3. Any "must refuse" case in section 6 is shown as text.
4. Deleting or changing a cited source leaves its unit unchanged.
5. Two runs with the same inputs differ.
6. A run makes a network or embedder call outside the injected givers.
7. With no sources listed, any unit appears.
8. A person checking units against their sources, on inputs fixed in advance and not used to build the gates, finds one that says more than they do. The bar is zero. Report the gap count beside it: refusing everything also scores zero.

## 9. Where the draft is wrong, circular or untestable

**Wrong**

- "Derive-say, generalized": gates 3 to 5. Step 4 also misses the existing realizer.
- "Give => have, generalized by janus": it is a table in `chat/engine.mjs` (`DERIVATIONS`, line 490) mapping one verb's roles to another's. The derivation floor closes one relation and cannot express it. Its "falsifier" is a note string; no code beside it runs it.
- "Whole, section, paragraph, clause": the fourth level in code is the sentence.
- "Void-satisfaction gives depth and length": the input tree gives both.
- "Null-bounded synonymy": needs the embedder.
- "Order read off the premise's arcs": a Wikidata value has no premise sentence. It needs a construction.
- "Woven with premise addresses": `of` accepts only existing entry ids (`pharos.mjs` line 569).

**Circular**

- The tree's author decides what counts as satisfied, then satisfaction reports success.
- Reading a sentence back with the parser that read the premise shows self-consistency, not truth.
- A composed text read back into the record would cite itself. The chat already reads giver text into the thread, so gate 11 must bar this path.
- "Time-varying claims need a dated giver" needs someone to say which claims vary. Use a declared table, never the tree author.

**Untestable as written**

- "Arbitrary in structure", "fluency", "salience", "register": no measure, and mostly no organ.
- "Never in ungrounded fact": testable only with typed segments **and** a rule for arrangement. Order, omission and "so" can each assert something.
- "Can: summaries, plans, arguments": each needs selection or linking rules that carry a licence. None was found. Version 1 can quote, list and state framed facts.

## 10. For the owner

- May compose use declared English constructions, as the research telling already does?
- Who may add a licence to the registry?
- Should derivation (version 2) start from `converse` rather than `derive-say`? Suggested yes, with its "almost" and name-matching cases as tests first.
