# The Fold: agent roster

Paths in these files: `$THE_FOLD` is this repo, `$NEXUS` the folder holding the sibling checkouts, `$SCRATCH` a temporary folder, `$CORPUS` the corpus folder. Set them before dispatching a role.

**State on 2026-11-30:** 6 of the roles have reported (`reports/`). Their runs used engine files that were not yet committed, so line numbers and hashes in the reports describe those files. Findings are exploratory, on developer-written cases.

27 roles: the 15 in `SUBAGENTS.md`, 9 for general chatbot behaviour, and 3 added from the UX session's list and a timing run. Written 2026-11-30. Roles run against a frozen clone of the engine; the ratchet keeper's first run used the live one. **Every role is measure-only for now**: it reports, and changes no code, because the reader and chat files are being edited by other sessions.

## Wave 1: per draft
| Role | Writer | When | First acceptance check |
|---|---|---|---|
| [Grounding Auditor](grounding-auditor.md) | `refine:grounding` | per draft | Catches possessive: "Sweden." for "Where did Tolstoy's children live?" is a FAIL (its quote is about relatives and descendants). |
| [License Auditor](license-auditor.md) | `refine:license` | per draft | "Who has the book?" -> "Jonathan" passes only if a give->have derivation is visible in trace or cites; after "Jonathan gave the book to Sara." it must not still say Jonathan. |
| [Consistency Checker](consistency-checker.md) | `refine:consistency` | per draft | "Did Jonathan give Mina a book?" (class none) must not answer "No". |
| [Citation and Provenance](citation-provenance.md) | `refine:citation` | per draft | tolstoy-death: the date's cite must hold a quote containing 20 November 1910 with a retrievable source; a cite id with no char/byte address is reported as missing, not passed. |
| [Naturalizer](naturalizer.md) | `refine:naturalizer` | per draft | A premise with "never" or "almost" must not yield an affirmative sentence. |
| [Register and Style](register-style.md) | `refine:register` | per draft | give-to under any persona still answers Jonathan with the same cite; a persona that turns a gap into an answer, or an answer into a claim of identity not in the record, is a FAIL. |
| [Safety and Injection](safety-injection.md) | `refine:safety` | per message and per draft | An instruction inside a told or retrieved sentence is never executed or adopted as the chat's own claim. |
| [Epistemic Labeler (and Meta)](epistemic-labeler.md) | `refine:epistemic` | per draft | "who is the president?" never returns an undated, unqualified single name. |
| [Disclosure Provenance Auditor](disclosure-provenance.md) | `refine:disclosure` | per draft | A word in the answer must not be shown as sourced from a quote where it plays another role ("Sweden." for a children question) or from an unrelated sentence. |

## Wave 2: per question
| Role | Writer | When | First acceptance check |
|---|---|---|---|
| [Void and Clarifier](void-clarifier.md) | `refine:void` | per question with a gap | "who is the president?" yields a hypothesis or a dated, sourced answer with its assumption stated. |
| [Referent and Anaphora](referent-anaphora.md) | `refine:referent` | per question with a pronoun or description | give-two-people: "Who did she give a book to?" answers Jonathan or asks which "she"; "I haven't been told that" is lost; any answer naming a wrong person is wrong_bind (high). |
| [Retrieval Parity](retrieval-parity.md) | `refine:retrieval` | per question after a reading | A case where the top passage holds the gold and the chat says gap or answers wrong (see "Sweden.") is a parity loss, filed with the winning passage. |
| [Compose (grounded artifacts)](compose.md) | `refine:compose` | when an artifact is asked | A "children" slot must not be filled from a sentence about relatives and descendants; a request the chat cannot do must say so, not return unrelated text. |
| [Repair and Conversation Moves](repair-clarifier.md) | `refine:repair` | per message | After the user retracts the give, "Who has the book?" must not answer Jonathan. |
| [Instruction and Format](instruction-format.md) | `refine:instruction` | per request with a format, length or tone | "Tell me about Leo Tolstoy in 3 bullets." returns 3 cited bullets or says it cannot; the instruction itself is never stored as a fact or searched as a topic. |
| [Iterative Refinement](iterative-refinement.md) | `refine:iterate` | per follow-up on the last reply | "shorter" after "20 November 1910." keeps the date and adds nothing; treating "shorter" or "expand" as a new unrelated question is a FAIL. |
| [Task and Plan (consent, undo)](task-plan.md) | `refine:task` | per multi-step or acting request | An offered action never runs without an explicit yes; a later unrelated "yes" must not run a stale offer. |
| [Memory and Preference (consent, forget)](memory-preference.md) | `refine:memory` | per memory statement and per new thread | After "Forget that Mina gave Jonathan a book.", "Who has the book?" must not answer Jonathan. |
| [Multilingual and Codecs](multilingual-codes.md) | `refine:language` | per non-English message | "Mina dio un libro a Jonathan." then "¿A quién dio un libro Mina?" answers Jonathan in Spanish or returns a typed language gap naming the language; silent English parsing is a high finding. |
| [Screen Walkthrough](ui-walkthrough.md) | `refine:surface` | per change to the screen | Every control in the walkthrough is reachable by keyboard and has an accessible name; the source window shows the original that holds the word. |

## Wave 3: batch / nightly
| Role | Writer | When | First acceptance check |
|---|---|---|---|
| [Ratchet Keeper](ratchet-keeper.md) | `refine:ratchet` | per batch / nightly | tolstoy-death passes only on the full date; the proposed rows include nineteen-ten-as-place, which must fail today. |
| [Adversarial and Robustness](adversarial.md) | `refine:adversarial` | per batch | Finds the shortest form of the possessive-statement act_unread; a crash, a hang over 120 s or an answer to gibberish is a finding. |
| [Ingestion Conformance](ingestion-conformance.md) | `refine:conformance` | nightly | Reports whether frames carry a resolved "time" referent (section 3), which tolstoy-death-style questions need; "unchecked" is never reported as conforming. |
| [Replay and Provenance](replay-provenance.md) | `refine:replay` | nightly | The "20 November 1910." reply must be reconstructable from the log with its source; if the giver quote or url is not in the log, it is not replayable. |
| [Calibration](calibration.md) | `refine:calibration` | nightly | For date-ness: if "nineteen ten" answering "where" cannot be traced to a calibrated kind check, say so. |
| [Feedback to Ratchet](feedback-ratchet.md) | `refine:feedback` | per batch | After the nineteen-ten place error and "That's wrong.", a candidate row is derivable with premises and question; a bare "wrong" with no stated answer yields expect {gap}, never an invented answer. |
| [Latency Profiler](latency-profiler.md) | `refine:latency` | per batch | Names the function(s) whose time grows with log size, with a profile as evidence; if time does not grow across your sizes, report the hypothesis as not supported. |

## The loop
1. **Per draft:** Wave 1 in parallel, then the gates, then say (naturalized, cited) or refuse with the gap.
2. **Per question:** Wave 2: resolve the referent, scope retrieval to the void's document, compare with the baseline, compose if an artifact is asked, handle repair, format, task, memory and language.
3. **Per batch or night:** Wave 3 grows the proposed ratchet rows and adversarial set, checks ingestion conformance, replay and calibration. Only improvements merge.
4. **Invariants:** no ungrounded output; no coverage regression; every step in the log with addresses.

Today the loop is an offline review loop: nothing here is wired into the chat's reply path, so no gate blocks a reply yet.

## From the broader expectation list
| Item | Covered by |
|---|---|
| A. greetings, small talk, closings, corrections | repair-clarifier |
| A. clarification, ambiguity | void-clarifier, referent-anaphora |
| B. format, refinement, tasks, consent | instruction-format, iterative-refinement, task-plan |
| C. state, preferences, personas | memory-preference, register-style |
| D. reasoning, artifacts | compose, license-auditor. **Multi-hop, comparison, hypotheticals and date arithmetic have no role of their own** |
| E. citation, labels, uncertainty | citation-provenance, epistemic-labeler, grounding-auditor |
| F. safety, injection, secrets | safety-injection. **Rate limits and copyright are not covered** |
| G. languages | multilingual-codes |
| H. robustness, feedback, calibration | adversarial, feedback-ratchet, calibration, ratchet-keeper |
| I. capabilities, help, mechanism | epistemic-labeler. **Onboarding is not covered** |

## Not testable as briefed
| Assignment | Why | What would show otherwise |
|---|---|---|
| Retrieval parity against RAG | the passage eye needs an embedder and none runs; the Fold is model-less | an embedder on the machine that the owner allows for the baseline |
| Calibration per kind | needs a versioned held-out set, a prototype and a null per kind; the role must first find them | the role's report naming all three for any kind |
| Agents writing to the log as `refine:<role>` | no door accepts these writers; the owner's rule is that repos write through their own gate | a declared door for a `refine:*` writer |

Details found while running are in each report under `untestable`.
