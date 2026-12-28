// native/chat/thread.mjs — A CONVERSATION AS A FOLD, answered by the same engine as the book.
//
// What the user SAYS is read, in order, through khora's one door (reading.js rowsOfFor: the UD codec and the kāraka labels), cut into
// sentences by the reader's own splitter, folded into one whole (text-mereology) and one cast (referents-in-order), and ingested by
// engine.mjs, the code the book panel runs. What the user ASKS is answered from that fold, in this order, and each step says what it
// used (the trace), so every reply is a mechanical consequence of what was said:
//   meta        "are you sure?"            what the last answer rested on
//   time        "what day is it?"          the clock (a code-giver), not the fold
//   identity    "who is he?" "who is Mina?" the referent's profile; a pronoun is bound by the cast (the question is probed as the next
//                                           sentence of the thread, causally: nothing after it is used)
//   relational  "who gave Mina the book?"  the engine's answer over the kāraka frames, matched by REFERENT, with its sentence
//   reference   "who is Tolstoy?"          the name is unknown to the thread: ask the givers (Wikidata), label it so
//   definition  "what is a dog?"           the givers' definition (kaikki / hyperlexicon), label it so
// No model anywhere. The fold of an unchanged thread is not recomputed: asking never changes it (state hash), and a statement
// re-folds the whole thread, which is milliseconds at conversation size.
import { fileReply } from "./file-ask.mjs";
import { textbookReply } from "./textbook-source.mjs";
import { createHash } from "node:crypto";
import os from "node:os";
import path from "node:path";
import { makeEngine, negMark } from "./engine.mjs";
import { phraseMeaning } from "./phrase-meaning.mjs";
import { storyReply, anotherAsked } from "./story-ask.mjs";
import { secondEye } from "./eye.mjs";
import { nameReply, fromBooks } from "./name-fold.mjs";
import { readThrough } from "./variants.mjs";
import { yesNoReply } from "./yesno.mjs";
import { englishWord } from "./english-words.mjs";
import { groundOf, groundGap, onlyAsOwner, KEEPS_ITS_OWN_WORDS } from "./ground.mjs";
import { openPhraseMemory } from "./phrase-memory.mjs";
import { slotOfGloss, clausesFor, openSlot, fitSlot } from "./slot.mjs";
import { wordRecord } from "./prosify-record.mjs";
import { voice } from "./mouth-voice.mjs";   // a local model, off unless FOLD_MOUTH names one: it may word a verdict or nominate a thought, gated
import { modelName, BUDGET, TIMED_OUT, within } from "./models.mjs";
import { modelIs, REMOTE } from "./remote-model.mjs";
import { sourceAnswer, aboutWords } from "./source-answer.mjs";
import { parseSource, pagesOf as ownPagesOf, sendsOf } from "./own-sources.mjs";
import { route, talk as modelTalk, markOf, foundOf } from "./talk.mjs";
import { pivot, wikiCode } from "./pivot.mjs";
import { reasonReply } from "./reason.mjs";
import { sumThought } from "./sum-thought.mjs";
import { pathToFileURL } from "node:url";
import { bindFromChain } from "./chain-who.mjs";   // who a pronoun is, where this binder said nobody and the reading chain holds someone
import { makeLangThread } from "./thread-lang.mjs";
import * as OUT from "./outcomes.mjs";   // what the person does after an answer a giver licensed: a push-back is a verdict, written to the log (outcomes.mjs)
import { theoryOf } from "./discourse.mjs";   // the chat's theory of the conversation, read off the ledger below (the Discourse panel)
import { rowsOfFor } from "../../Zenodotus/native/reading.js";
import { recordAct } from "../../Zenodotus/native/the-fold/pharos-gate.mjs";
import { translate, languageName } from "./translate.mjs";
import * as READING from "../../Zenodotus/native/reading.js";   // readerFor (the language gate and the recaser: Parsing fixes) is optional here: a namespace import does not fail where it is not there yet
import { splitSentences } from "../../Zenodotus/native/adapters/text/spans.js";
import { priorsFor, abbreviationsFor } from "../../Zenodotus/native/the-fold/read-core.mjs";
import { mereologyBuilder } from "../../Zenodotus/native/adapters/text/text-mereology.mjs";
import { referentsInOrder } from "../../Zenodotus/native/adapters/text/referents-in-order.mjs";
import { proformsOfParse, featsOf } from "../../Zenodotus/native/adapters/text/gender-from-corpus.js";
import { classifyWord } from "../../Zenodotus/native/adapters/text/wordclass.js";
import { loadNameGender, MIN_EVIDENCE } from "../../Zenodotus/native/adapters/text/name-gender.js";
// the given-name prior (another session's module): a title before a name, then the name's dictionary given-name sense, then the Wikidata given-name snapshot, each saying where it came from and how often that source was right on held-out novels. Absent, the older table below is used if there is one, and the gap is said.
const genderMod = await import("../../Zenodotus/native/adapters/text/gender-of-words.js").catch(() => null);
import { makeIdeation } from "./ideation.mjs";
import { weaveOne as weaveEntry, readKinds } from "./record.mjs";
import { logDir } from "./log-dir.mjs";
import { kinRuleOf, lintKinClaim, kinAtom } from "./janus-lint.mjs";
import { atomTable, kinFactsFrom } from "./kin-facts.mjs";
import { reconcile } from "./reconcile.mjs";
import { makeDoors, fetchJson } from "./doors.mjs";
import { askOrgans, organReply, releasedOf } from "./organs.mjs";
import { beliefGraph } from "./surprise.mjs";
import { writeParses } from "./parse-log.mjs";
import { readWhen, dateIn } from "./when-ask.mjs";
import { routeOf, meets as meetsDemand, noLive, refinementOf } from "./route.mjs";
import { expectNext } from "./think.mjs";
import { makeWeb, SETUP as WEB_SETUP } from "./web.mjs";
import { given, LICENSES, factQuestion, answerFact, wikiOpening } from "./givens.mjs";
import { beings, claims as eotClaims } from "./eot-claims.mjs";
import { makeCorpus, outsideNames } from "./corpus.mjs";
import { makeMemory, qualifiers } from "./memory.mjs";
import { makeProjection, KINDS as WHERE_KINDS } from "./where.mjs";
import { LABEL, MARK_TEXT, marksOf, candidates, judge, takenAs } from "./acts.mjs";
import { settled } from "./hunt-check.mjs";
import { compareBindings, compareSpeakers } from "./compare-read.mjs";
import { quotesOf } from "../../Zenodotus/native/adapters/text/speakers.js";   // where a quotation opens and closes (a scan of the quote marks, no language): the canonical read's own piece
import { condense } from "./condense.mjs";
import { detok } from "./personas.mjs";
// the puzzle reader is another session's organ (pure; imports only the reasoner): without it the door is off and says so
const puzzleOrgan = await import("../../Zenodotus/native/organs/puzzle-reader.js").catch(() => null);
// the void hunt (declare what is missing, read whole pages for what fills it) is another session's pair of organs, imported the same way: absent, the door is off and the search door answers
const huntOrgan = await import("../../Zenodotus/native/organs/void-hunt.js").catch(() => null), huntSources = await import("../../Zenodotus/native/organs/hunt-sources.js").catch(() => null);
// a near verb that stands in for the question's verb when the choice does not move the answer (organs/verb-equivalents.js, another session's; the owner, 2026-11-24: "if its within a DMD then why not?"),
// with the frozen local embedder it needs. Either absent: no substitution, said in the trace (a typed gap, never a silent degrade).
// the words that STATE a person's gender ("Natasha is a man"), as the English reader's declared lexicon (authored here, with the author as giver: no giver lists them; another language has no table, and a
// statement of gender in it is read as any statement). "x" is "they".
const GENDER_WORDS = Object.freeze({ man: "m", boy: "m", gentleman: "m", male: "m", woman: "f", girl: "f", lady: "f", female: "f", nonbinary: "x" });
const verbOrgan = await import("../../Zenodotus/native/organs/verb-equivalents.js").catch(() => null), embedMod = await import("../../Zenodotus/native/adapters/text/embed-personhood.js").catch(() => null);
// THE CODE OFFER (the code session's measured mark, eval/route-mark): a request the chat would refuse is checked for closeness to what functions on this machine say they do. It measures TOPIC, not intent (63% of plain
// requests hit; 3.7% of ordinary chat and 8.3% of non-data imperatives like "open the door" are flagged too: FRESH, developer-written stress set), so it is a WEAK hint: the chat only OFFERS, quotes the nearest function's own
// words so a wrong offer looks wrong, and runs nothing until the user says yes. T = 0.673, the 97.5th percentile of the closeness of 300 NUS SMS messages (DEV), from eval/route-mark/RESULTS.md.
const CODE_ROUTE_T = 0.673;
const codeRoute = await import("./code-route.mjs").catch(() => null), codeMeaning = await import("./code-meaning.mjs").catch(() => null);
const langid = await import("../../Zenodotus/native/the-fold/langid.mjs").catch(() => null);
const langPlace = await import("./language-place.mjs").catch(() => null);   // which other language's prior holds a short message's words (the gate's undecided case)
let identifierWorksP = null, identifierKnown = null;   // whether this priors home has a language identifier at all (the 20-file stand-in has none): tested once, on a fixed English sentence
const identifierWorks = () => (identifierWorksP ??= Promise.resolve().then(() => langid?.identifyLanguage?.("This is a sentence written in English.")).then((r) => r?.language === "eng").catch(() => false).then((v) => (identifierKnown = v)));
// the gate loads the language identifier and the lexicons on its first call (a minute on the real priors): warmed when this module loads, so the first message of a conversation does not pay for it
if (READING.readerFor) Promise.resolve().then(() => READING.readerFor("This is a sentence written in English.", { thread: "eng" })).catch(() => {});
let sharedEmbedder = null;   // one vector library per process, shared by every thread (the persona fold is a thread too)

const WH = new Set(["who", "whom", "what"]);
// the English reader's declared verbs for the two events of a life a giver dates and places
const LIFE_EVENT = Object.freeze({ die: "death", born: "birth", bear: "birth", write: "writing" });
const WH_ANY = new Set(["who", "whom", "what", "when", "where", "why", "how", "which"]);
// the English reader's verb that asks for a word's meaning ("what does X mean?"): the answer is in the LOCAL dictionary, so nothing leaves the machine
const DEFINE_VERBS = new Set(["mean"]);
const brief = (x) => { let t; try { t = typeof x === "string" ? x : JSON.stringify(x); } catch { t = String(x); } return t && t.length > 140 ? `${t.slice(0, 139)}…` : t; };

// ARITHMETIC: a tool, not a guess. Tokens come from the reader's rows; a question is a calculation only if EVERY word in it is a number, an
// operator or a filler word of the closed class below ("what is 12 times 7?"); anything else (units, nouns) is not arithmetic. No eval.
const OPS = new Map([["plus", "+"], ["+", "+"], ["minus", "-"], ["-", "-"], ["−", "-"], ["times", "*"], ["multiply", "*"], ["multiplied", "*"], ["x", "*"], ["×", "*"], ["*", "*"], ["divide", "/"], ["divided", "/"], ["over", "/"], ["/", "/"], ["÷", "/"]]);
const FILLER = new Set(["what", "is", "be", "'s", "’s", "the", "by", "equal", "equals", "calculate", "compute", "how", "much", "and", "to", "tell", "me", "=", "?", "of"]);
const num = (t) => { const c = t.split(",").join(""); return c !== "" && !Number.isNaN(Number(c)) ? Number(c) : null; };
// the one date reader (when-ask.mjs), exported from here for the callers that already ask this file for it
export { dateIn };
let CLAUSES = null;   // janus's clause cutter, loaded once, for the claims whose surprise is measured

export function calculate(rows) {
  if (rows.some((r) => r.form === "(" || r.form === ")")) return null;   // brackets change the order and this left-to-right reading has none: (3 + 4) * 12 is not 3 + 4 * 12 (the math organ reads it)
  const toks = rows.filter((r) => r.upos !== "PUNCT" || OPS.has(r.form) || r.form === "%" || r.form === "=").map((r) => String(r.form).toLowerCase());
  const seq = []; let i = 0, nums = 0;
  while (i < toks.length) {
    const t = toks[i], v = num(t);
    if (v !== null) { if (toks[i + 1] === "%" && toks[i + 2] === "of" && num(toks[i + 3] ?? "") !== null) { seq.push((v / 100) * num(toks[i + 3])); nums += 2; i += 4; continue; } seq.push(v); nums++; i++; continue; }
    if (OPS.has(t)) { seq.push(OPS.get(t)); i++; continue; }
    if (FILLER.has(t) || t === "%") { i++; continue; }
    return null;   // a word that is not arithmetic: this is not a calculation
  }
  if (nums < 2 || typeof seq[0] !== "number" || seq.some((x, k) => (k % 2 === 0) !== (typeof x === "number"))) return null;
  const pass = (ops) => { for (let k = 1; k < seq.length; k += 2) if (ops.includes(seq[k])) { const a = seq[k - 1], b = seq[k + 1]; if (seq[k] === "/" && b === 0) return false; seq.splice(k - 1, 3, seq[k] === "*" ? a * b : seq[k] === "/" ? a / b : seq[k] === "+" ? a + b : a - b); k -= 2; } return true; };
  const expr = toks.join(" ");
  if (!pass(["*", "/"])) return { expression: expr, value: null, error: "division by zero" };
  pass(["+", "-"]);
  return { expression: expr, value: Math.round(seq[0] * 1e9) / 1e9 };
}
// THE MATH ORGAN (the-fold/arithmetic.js) with mathjs: expressions with brackets, powers and roots, unit conversions, statistics, one-unknown equations. A number is computed, never generated.
// mathjs is the engine handed to the organ. It is looked for in $MATHJS_DIR, then as an installed package, then in the sibling khora checkout; none of the three is a typed gap in the state, and the
// reader's own four-operator reading above still answers.
const mathMod = await import("../../Zenodotus/native/the-fold/arithmetic.js").catch(() => null);
const mathLib = await (async () => {
  const entry = (dir) => new URL(`file://${dir}/lib/esm/index.js`).href;
  const sibling = new URL("../../khora/node_modules/mathjs/lib/esm/index.js", import.meta.url).href;
  for (const at of [process.env.MATHJS_DIR ? entry(process.env.MATHJS_DIR) : null, "mathjs", sibling].filter(Boolean)) {
    try { const m = await import(at); return m.create(m.all); } catch { /* the next place */ }
  }
  return null;
})();
export const MATH = Object.freeze(mathLib && mathMod ? { on: true, version: mathLib.version } : { on: false, why: mathMod ? "mathjs is not installed (set MATHJS_DIR, or install it in the khora checkout)" : "the math organ (native/the-fold/arithmetic.js) is not in this checkout" });
/** compute(text) -> { expression, value, display } or null (not a computation the organ is sure of: the caller goes on) */
export function compute(text) {
  if (!MATH.on) return null;
  // an expression inside other words is only a computation when the message ASKS (a question mark of any script): "I paid 3 + 4 dollars yesterday." is something said, not a sum
  const asks = [..."?？؟;;"].some((m) => String(text ?? "").trim().endsWith(m));
  for (const read of [mathMod.checkShaped, mathMod.checkArithmetic, ...(asks ? [mathMod.checkNotation] : [])]) {
    let r = null; try { r = read(String(text ?? ""), { math: mathLib }); } catch { r = null; }
    if (r && !r.gap && r.display !== undefined && r.expression) return { expression: r.expression, value: r.value, display: r.display, by: `mathjs ${MATH.version}` };
  }
  return null;
}
// THE INGESTED CORPUS, one index for the process. It is large (hundreds of megabytes) and takes seconds to build, so it is built at the FIRST question that needs it, never at startup: five chat
// servers on one machine each holding it unasked ran the machine out of memory (2026-11-30). Off under `node --test` and with CHAT_CORPUS=off.
// What the chat's OWN reply carried that the model's words replace, never to ride along with them (found 2026-12-11: the model answered "12 times 12 is 144" and the screen drew the calculator card and the label "Computed"
// over it, because the model's reply was built from the chat's own and kept its `calc`). The model's reply keeps the question, the trace and the language, and none of the chat's own findings.
const DERIVED_BY_CHAT = Object.freeze({ calc: undefined, record: undefined, own: undefined, alternatives: undefined, data: undefined, detail: undefined });
let sharedCorpus = null;
const corpusFor = (rowsOf) => (process.env.NODE_TEST_CONTEXT || process.env.CHAT_CORPUS === "off" ? null : (sharedCorpus ??= makeCorpus({ rowsOf })));
// the English calendar's words (days, months, parts of the day): a declared list, the reader's own language only
const CALENDAR = new Set(["monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday", "january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december", "morning", "afternoon", "evening", "night", "noon", "midnight", "weekend"]);
// A DATE IS NOT A PLACE. "died in nineteen ten": the parser hangs the phrase on the verb as a locus (its case word is "in"), so "Where did he die?" was answered with the year. A phrase after "in" or "on"
// that is nothing but a number is a time; one that holds a word besides ("at 42 Oak Street") is left as it was read.
function dated(rows) {
  if (!rows) return rows;
  return rows.map((r) => {
    if (r.panini !== "adhikaraṇa" && r.panini !== "kāla") return r;
    const kids = rows.filter((x) => x.head === r.id), cased = kids.find((x) => x.deprel === "case" && ["in", "on", "at", "during"].includes(String(x.form).toLowerCase())); if (!cased) return r;
    if (CALENDAR.has(String(r.lemma ?? r.form).toLowerCase())) return { ...r, panini: "kāla", karakaContested: null };   // "on Tuesday", "in May", "in the evening": a day is not also a place, whatever the parser left open
    return r.upos === "NUM" && String(cased.form).toLowerCase() !== "at" && kids.every((x) => x === cased || x.upos === "NUM" || x.upos === "PUNCT") ? { ...r, panini: "kāla", karakaContested: null } : r;
  });
}
// small talk: closed-class words only, and only when the whole message is short
// WHAT THE CHAT IS, SAID FROM WHAT IS RUNNING (it used to say "there is no language model in me" while one was wording the replies)
export const helpText = (model = modelName()) => `I can tell you the date and the time, do arithmetic, define words, look things up and quote the source, and remember what you tell me and answer questions about it. ${model ? `With ${modelIs(model).the} I can also chat, give suggestions and draft text, and I mark those as the model's own words.` : "I can't write, research or act on requests, and there's no language model in me."}`;
export const reachText = (mode = netMode()) => `${mode === "local" ? "Not at the moment: your privacy setting keeps everything on this computer." : "Only to look things up: I can read Wikipedia, Wikidata and Wiktionary, and I name the source when I do."} I remember what you tell me in this chat. I can't open pages you point me to, see or hear anything, or do anything outside this chat.`;
const netMode = () => { try { return JSON.parse(process.env.FOLD_NET ?? "{}").mode ?? "internet"; } catch { return "internet"; } };
export const selfText = (model = modelName()) => `I'm a program that reads what you tell me into a map of who did what to whom, and answers from it. ${model ? `${modelIs(model).a} words some of my replies; what I state as fact comes from what you've told me, from sources I name (English Wiktionary, Wikidata, Wikipedia) or from calculation.` : "There is no language model in me: I only know what you've said, plus English Wiktionary, Wikidata and Wikipedia when I have to look something up, and I say when I do."}`;
// the English reader's small-talk table (a declared parameter of the English reader, one place): word -> the social reply. Authored chrome.
const SMALL = [[["hello", "hi", "hey", "greeting"], "Hello."], [["thank", "thanks"], "You're welcome."], [["bye", "goodbye"], "Goodbye."], [["help"], helpText]];
const NOMINAL = new Set(["PROPN", "NOUN", "PRON"]);
// a REQUEST (an imperative): the reader marks the root verb Mood=Imp, or as a bare infinitive (VerbForm=Inf), and it has no subject, no
// auxiliary and no "to" of its own ("go research it", "tell me a joke"); such a sentence is not a fact and is not read into the fold
const isRequest = (rows, root) => { if (!root || root.upos !== "VERB") return false; const f = featsOf(root.feats); if (f.Mood !== "Imp" && f.VerbForm !== "Inf") return false; return !rows.some((r) => r.head === root.id && ["nsubj", "csubj", "nsubj:pass", "aux", "aux:pass", "mark", "expl"].includes(r.deprel)); };
// trailing characters off a string, without a pattern (the project counts regex applications, and a pattern on text is not how language is read)
const trimEnd = (s, chars) => { let e = String(s).length; while (e > 0 && chars.includes(String(s)[e - 1])) e--; return String(s).slice(0, e); };
const quote = (s) => `“${String(s).trim()}”`;
const cap = (s) => (s ? s[0].toUpperCase() + s.slice(1) : s);
const sha = (s) => createHash("sha256").update(String(s)).digest("hex").slice(0, 16);

// the closed paradigm of the two participants, for SAYING a told "I" to the one who told it ("you") and a told "you" back as "I": a form by its place in the clause (subject, object, possessive before a noun, possessive alone, reflexive)
const PARTICIPANT_FORMS = Object.freeze({ you: Object.freeze({ nom: "you", acc: "you", det: "your", ind: "yours", refl: "yourself" }), me: Object.freeze({ nom: "I", acc: "me", det: "my", ind: "mine", refl: "myself" }) });
/** makeThread({ hl, know, now }) → { say, ask, state }.  know: the givers (demo/knowledge.mjs makeKnowledge) or null (typed gaps). */
/** a thread that cannot read: it answers every message with the reason and holds nothing */
export function unreadingThread(id, why) {
  const text = `I can't read anything right now, so nothing you type is taken in. ${why}. Set up what is missing and restart me.`;
  const reply = async (message) => ({ question: String(message ?? ""), type: "unread", handled: false, gap: "no_reader", text, tools: [], cites: [], trace: [{ step: "reader", gap: why }] });
  return { id, tryOwn: async () => ({ ok: false, gap: "no_reader", why }), turn: reply, ask: reply, say: reply, setPersona: async () => {}, discourse: () => ({ gap: why }), ledger: () => [], doors: () => [], bindings: () => [], participants: () => [], compareDone: async () => {}, ideation: null, engine: { S: {} }, state: () => ({ id, sentences: 0, referents: 0, reader: why }) };
}
let tiesOnce = null;   // janus's WordNet ties (opposites, synonyms): loaded once; where janus or WordNet is absent, none, and the rules that need them stay silent
const wordTies = () => (tiesOnce ??= process.env.JANUS_HOME && process.env.WORDNET_ZIP ? import(pathToFileURL(path.join(process.env.JANUS_HOME, "native", "organs", "word-ties.mjs")).href).then((m) => m.wordnetTies).catch(() => null) : Promise.resolve(null));
export async function makeThread({ hl, know = null, now = () => new Date(), janus = null, thinker = undefined, web = undefined, own = undefined, log = null, getJson = undefined, verbEmbed = null, codeRouter = undefined, compare = process.env.CHAT_COMPARE === "1", compareRead = null } = {}) {
  // ON THE RECORD (pharos WRITES-TO-PHAROS): rowsOfFor parses and writes nothing, so what a turn parsed is noted here by hash and written as one entry when the turn ends
  const read0 = await rowsOfFor("eng"), parsed = [];
  // A READER THAT DID NOT LOAD IS SAID, to every message, with what is missing (it used to surface as "read0.rowsOf is not a function")
  if (typeof read0?.rowsOf !== "function") return unreadingThread(`thread:unread-${createHash("sha256").update(`${now().toISOString()}${Math.random()}`).digest("hex").slice(0, 16)}`, read0?.gap ?? "the English reader did not load");
  const reads = new Map();   // text → { rows, corrected }, for the log's `parse` entries (parse-log.mjs)
  const keptAs = (language) => (text, rows, by) => reads.set(text, { rows: (rows ?? []).map((r) => ({ ...r })), language, reader: by });
  const parser0 = { ...read0, rowsOf: (t, o) => { parsed.push(createHash("sha256").update(String(t ?? "")).digest("hex")); const rows = read0.rowsOf(t, o); reads.set(String(t ?? ""), { rows: (rows ?? []).map((r) => ({ ...r })) }); return rows; } };
  const recordParses = () => {
    if (!parsed.length) return;
    const hashes = parsed.splice(0);
    recordAct({ door: "native/chat/thread.mjs#makeThread", text: hashes.join(""), stem: "eng", used: ["pos"], allowDegraded: true, body: { texts: hashes.length, sha256: hashes.slice(0, 200), what: "rows read by the chat, not the canonical read; addr is of the hashes" } });
  };
  const pr = priorsFor("eng"), engine = await makeEngine({ hl });
  // THE REAL READER'S OWN DOOR FOR A MESSAGE (reading.js readerFor, Parsing fixes): the English reader is handed the names this thread was told, so a name typed without a capital is read as a name (the recaser); and which
  // language a message is in is asked before it is read (below, in turn()). Without readerFor the chat reads as it did.
  const parser = { ...parser0, rowsOf: (t, o) => { const out = dated(parser0.rowsOf(t, { known: [...new Set((cast?.referents ?? []).filter((b) => b.kind === "name").map((b) => b.forms?.[0]?.[0]).filter(Boolean))], ...(o ?? {}) }));
    const kept = reads.get(String(t ?? "")); if (kept && out && JSON.stringify(out) !== JSON.stringify(kept.rows)) kept.corrected = out.map((r) => ({ ...r })); return out; } };
  // many sentences about to be read are parsed together, where the reader can
  const knownNames = () => [...new Set((cast?.referents ?? []).filter((b) => b.kind === "name").map((b) => b.forms?.[0]?.[0]).filter(Boolean))];
  const together = (cut) => { try { parser0.prefetch?.(cut.map((c) => c.text ?? c), { known: knownNames() }); } catch { /* each is then read alone, and a failure is said there */ } return cut; };
  const commonNoun = (t) => { const c = classifyWord(t, { posPrior: pr.posPrior }); if (!c?.found || !(c.total > 0)) return false; const n = (u) => c.candidates.filter((x) => x.upos === u).reduce((a, x) => a + x.count, 0); return n("NOUN") > n("PROPN"); };
  const wordKnown = (r) => { const c = classifyWord(String(r.form).toLowerCase(), { posPrior: pr.posPrior }); return (!!c?.found && c.total > 0) || englishWord(r); };   // a word the reader's part-of-speech prior holds, or the dictionary lists
  // the given-name table (a giver, with its provenance inside the file): a name's lean for he / she until the thread's own pronouns say otherwise
  const table = loadNameGender();
  // a missing prior is a gap said, never a silent degrade (nexus rule 2): without this table no name's gender is known, so no pronoun is steered by a name's lean and the fit of a name
  // to "he" or "she" cannot be checked. It was missing from this checkout for the whole session (found by the other session, 2026-11-23); the state and the pairing say so.
  // WHAT THE USER SAID IN AN EARLIER THREAD (the owner, 2026-11-24: "the system will be right next time"): each correction is written to the log (kind `correction`: { key, class, said, thread, was }) and read back
  // HERE, at the start of every thread, by the prior's own reader (gender-of-words.js readCorrections: log order, the newest wins, null retracts). The prior ranks it first among its sources, as "told", with the
  // user's own words as its reason; the thread's own pro-forms still overcome it. Without a log, or without the prior, nothing is remembered (state().priors.corrections says which).
  let corrections = null; try { if (log && genderMod?.readCorrections) corrections = genderMod.readCorrections(readKinds(log, ["correction"])); } catch { /* an unreadable log remembers nothing */ }
  const nameGender = genderMod?.makeDefaultNameGenderPrior ? genderMod.makeDefaultNameGenderPrior({ corrections }) : null;
  const legacyGender = (words) => { let m = 0, f = 0; for (const w of words ?? []) { const c = table?.words?.[String(w).toLowerCase()]; if (c) { m += c[0]; f += c[1]; } } return m + f >= MIN_EVIDENCE && m !== f ? (m > f ? "m" : "f") : null; };
  const nameGenderGap = nameGender && !nameGender.missing ? null : table ? null : nameGender ? "no table of given names (native/adapters/text/name-gender/dictionary-en.json has not been built; scripts/build-name-gender-dictionary.mjs builds it): a name's gender cannot be checked" : "no table of given names (native/adapters/text/gender-of-words.js and name-gender/ are not in this checkout): a name's gender cannot be checked";
  const priorUsable = !!nameGender && (!nameGender.missing || !!corrections?.size);   // what the user told us works with no table of given names
  const genderOf = (words) => (priorUsable ? nameGender.genderOf(words) : legacyGender(words));
  const genderWhy = (words) => (priorUsable ? nameGender.explain(words) : null);
  const classOfWords = (words) => { const e = genderWhy(words); return e ? e.class ?? e.gender ?? null : legacyGender(words); };   // m, f, or x (the user said this person goes by "they")   // { gender, source, word, reliability: { text }, open }
  const abbr = (t) => abbreviationsFor(t, { priors: pr, aliases: [], abbreviations: null }).set;
  const id = `thread:${sha(now().toISOString() + Math.random())}`;
  let text = "", parse = [], folded = "", cast = null, last = null, persona = null, chainBound = null;
  // A PERSONA is a prompt read as a document ABOUT the assistant: its sentences about the protagonist are read into a fold of their own (as the
  // prompt's words, door: given), and a question about "you" is asked of THAT fold with "you" turned into the persona's name. No model: what the
  // persona can say about itself is what its prompt says.
  let personaFold = null, personaOriginal = new Map();
  const youRow = (r) => (r.upos === "PRON" && featsOf(r.feats).Person === "2") || String(r.lemma ?? r.form).toLowerCase() === "u";
  // the closed-class forms of "be", "have" and "do" that change when "you" becomes a name (the English reader's declared table: nothing open-class is inflected)
  const AGREE = new Map([["are", "is"], ["were", "was"], ["'re", "is"], ["’re", "is"], ["have", "has"], ["do", "does"]]);
  /** a prompt sentence told about the persona: the prompt's own "you" is the persona's name ("You were made by Cap'n Bob" -> "Captain Salt was made by Cap'n Bob"), so the fold has one referent for it */
  const aboutPersona = (sentence, name) => {
    const rows = parser.rowsOf(sentence) ?? []; if (!rows.some(youRow)) return sentence;
    const youVerbs = new Set(rows.filter((r) => youRow(r) && String(r.deprel).startsWith("nsubj")).map((r) => r.head));
    return detok(rows.map((r) => (youRow(r) ? (r.deprel === "nmod:poss" ? `${name}'s` : name) : (r.upos === "AUX" && youVerbs.has(r.head) && AGREE.has(String(r.form).toLowerCase()) ? AGREE.get(String(r.form).toLowerCase()) : r.form))), rows);
  };
  // A persona's fold reads its PROMPT and nothing of this conversation, so it is kept once built: one persona per message means a chat that alternates two personas switched back and forth, and
  // each switch re-read a long prompt from the start (found 2026-12-10: Grok then Claude then Grok, about a minute for each Claude message). Keyed by the prompt itself, so a changed prompt is read again.
  const personaFolds = new Map();
  const setPersona = async (pz) => {
    persona = pz ?? null; personaFold = null; personaOriginal = new Map();
    const kept = pz?.text && pz.name ? personaFolds.get(`${pz.path ?? pz.name}|${pz.text.length}|${pz.text.slice(0, 64)}|${pz.text.slice(-64)}`) : null;
    if (kept) { personaFold = kept.fold; personaOriginal = kept.original; return; }
    if (pz?.text && pz.name) {
      const sents = splitSentences(pz.text, { abbreviations: abbr(pz.text) }).map((c) => c.text.trim()).filter(Boolean);
      const told = sents.map((x) => { const t = aboutPersona(x, pz.name); if (t !== x) personaOriginal.set(t, x); return t; });
      const f = await makeThread({ hl }); await f.say(told.join(" "), { given: `${pz.label ?? pz.name}'s prompt` }); personaFold = f;
      personaFolds.set(`${pz.path ?? pz.name}|${pz.text.length}|${pz.text.slice(0, 64)}|${pz.text.slice(-64)}`, { fold: f, original: personaOriginal });
    }
  };
  // ideation: candidates put forward, tested, and read back off the shared log (ideation.mjs). Needs the log; without janus mounted the
  // candidates are still written but nothing is judged, and the reply says nothing was linted.
  const ideation = log ? makeIdeation({ threadId: id, h: log, janus }) : null;
  const givenAt = new Map();            // order of a sentence of the thread -> the giver that supplied it (not the user): "Wikidata"
  const kinAtoms = atomTable(janus?.lexicon ?? null);
  const kinFacts = () => kinFactsFrom({ sentences: parse.map((p) => ({ order: p.order, offset: p.offset, text: p.text, rows: p.rows, told: !givenAt.has(p.order) })), atoms: kinAtoms, id, refName: (form) => (cast?.referents ?? []).find((b) => (b.forms ?? []).some(([f]) => String(f).toLowerCase() === String(form).toLowerCase()))?.ref ?? null });
  // DOORS (doors.mjs): the declared ways out of the thread. Not knowing is the signal to use one: a gap with a shape that a door fills is
  // researched by the chat itself, and `pending` is the open gap "go research it" means.
  const qids = new Map();               // lower-cased name -> Wikidata id, set when a door found the person
  const setQid = (names, qid) => { for (const n of names) if (n && qid) qids.set(String(n).toLowerCase(), qid); };
  const corpus = corpusFor((x) => parser0.rowsOf(x) ?? []); let askedNow = [];
  const doors = makeDoors({ corpus, know, janus, now, reason: !!puzzleOrgan, hunt: !!(huntOrgan && huntSources), ...(getJson ? { getJson } : {}), calculate, compute, rowsOf: (s) => parser.rowsOf(s) ?? [], sentences: (t) => splitSentences(t, { abbreviations: abbr(t) }).map((c) => c.text), threadId: id, log });
  const puzzleOf = (text) => {
    if (!puzzleOrgan) return null;
    const sents = together(splitSentences(String(text ?? ""), { abbreviations: abbr(String(text ?? "")) })).map((c, i) => ({ order: i, text: c.text, rows: parser.rowsOf(c.text) ?? [] }));
    if (sents.length < 3) return null;
    const r = puzzleOrgan.readPuzzle(sents, { reader: puzzleOrgan.READER });
    return r?.read?.items?.items?.length >= 2 && r?.read?.agents?.length >= 2 ? r : null;   // a list of things and at least two people: the scene of a puzzle
  };
  const refByForm = (name) => (cast?.referents ?? []).find((x) => (x.forms ?? []).some(([f]) => String(f).toLowerCase() === String(name).toLowerCase()))?.ref ?? null;
  const givenPersons = new Set();        // refs a giver confirmed as people (the person door: Wikidata "instance of human"): a better candidate for he or she than a being of unknown kind
  const told = new Map();               // ref -> "m" | "f" | "x" (they): a class the user settled, by answering "Do you mean ...?" or by correcting a binding (presented evidence, never a guess)
  let lastBinding = null;               // the last pronoun the chat settled for the user, by asking or by its own pick: { cls, ref, label, pron }. "No, I meant Jordan" and "that's not right, she is Jordan" correct THIS.
  // A BINDING STATEMENT, read from the reader's rows (never a pattern on words): "she is Jordan" (a name that is the complement of a copula whose subject is a personal pronoun), "they means Casey" /
  // "I meant Jordan" (a name that is the object of "mean"), "Natasha is a man" (a name whose copula complement states a gender). The first two say who a pronoun is; the last says what a name is.
  const chunkOf = (rows, n) => [n, ...rows.filter((r) => r.head === n.id && r.upos === "PROPN" && ["compound", "flat", "flat:name"].includes(r.deprel))].sort((a, b) => a.id - b.id).map((r) => r.form).join(" ");
  const bindingOf = (rows) => {
    const kids = (h) => rows.filter((r) => r.head === h.id), lem = (r) => String(r.lemma ?? r.form).toLowerCase();
    // a QUESTION ("Is she Jordan?": a final question mark, or an auxiliary before its subject) asks, it does not tell; a NEGATED clause ("She is not Jordan.": a negative mark after the subject) says who it is NOT, which is not a binding
    const first = rows.find((r) => r.upos !== "PUNCT"); if (rows.some((r) => r.form === "?") || (first?.upos === "AUX" && rows.some((r) => String(r.deprel).startsWith("nsubj") && r.id > first.id))) return null;
    const negAfter = (subj) => rows.some((r) => negMark(r) && r.id > subj.id);
    const personal = (r) => r.upos === "PRON" && String(r.deprel).startsWith("nsubj") && featsOf(r.feats).Person === "3" && featsOf(r.feats).PronType === "Prs";
    const clsOf = (r) => { const F = featsOf(r.feats); return F.Gender === "Masc" ? "m" : F.Gender === "Fem" ? "f" : F.Number === "Plur" ? "x" : null; };
    for (const n of rows) {
      if (n.upos !== "PROPN" || ["compound", "flat", "flat:name"].includes(n.deprel)) continue;
      const mine = kids(n), h = rows.find((r) => r.id === n.head);
      const sp = mine.find(personal); if (sp && mine.some((r) => r.deprel === "cop") && clsOf(sp) && !negAfter(sp)) return { kind: "pronoun", name: chunkOf(rows, n), cls: clsOf(sp), pron: String(sp.form).toLowerCase() };
      if (h?.upos === "VERB" && lem(h) === "mean" && n.deprel === "obj") {
        const hs = kids(h).find((r) => r.upos === "PRON" && String(r.deprel).startsWith("nsubj"));
        if (hs && negAfter(hs)) continue;
        if (hs && featsOf(hs.feats).Person === "1") return { kind: "meant", name: chunkOf(rows, n) };
        if (hs && personal(hs) && clsOf(hs)) return { kind: "pronoun", name: chunkOf(rows, n), cls: clsOf(hs), pron: String(hs.form).toLowerCase() };
      }
      if (h && String(n.deprel).startsWith("nsubj") && kids(h).some((r) => r.deprel === "cop") && GENDER_WORDS[lem(h)] && !negAfter(n)) {
        const cop = kids(h).find((r) => r.deprel === "cop");
        return { kind: "class", name: chunkOf(rows, n), cls: GENDER_WORDS[lem(h)], said: detok(rows.filter((r) => r.id > cop.id && r.upos !== "PUNCT").map((r) => r.form)) };
      }
    }
    return null;
  };
  const beingNamed = (chunk) => (cast?.referents ?? []).find((b) => b.kind === "name" && (b.forms ?? []).some(([f]) => String(f).toLowerCase() === String(chunk).toLowerCase())) ?? null;
  // WHO A PRONOUN MEANS. A being's class (m / f) is known from what the user settled, from the pro-forms the thread attached to it, or from the given-name table if there is one. A man with
  // no evidence about two people does not pick the first: "Pierre met Natasha. She smiled." leaves "she" OPEN between them, and he asks (the other session's probe: with no table the chat bound
  // the pronoun to the first-named person whatever its gender, 3 of 8 right). A being that only ever fills a place (a locus) is not a candidate for he or she.
  // the class a pronoun FORM carries is read off the thread's own rows (the reader's Gender feature on a third-person pronoun), never listed here; a pro-form the clause attached to a being
  // ("Pierre took HIS hat") is evidence even when it is the only one: a sign test needs several, a man needs one
  const proformEvidence = (b) => { const cls = new Map(); for (const p of parse) for (const r of p.rows) if (r.upos === "PRON") { const F = featsOf(r.feats); if (F.Person === "3" && (F.Gender === "Masc" || F.Gender === "Fem")) cls.set(String(r.form).toLowerCase(), F.Gender === "Masc" ? "m" : "f"); }
    let m = 0, f = 0; for (const [form, n] of b.proformForms ?? []) { const c = cls.get(String(form).toLowerCase()); if (c === "m") m += n; else if (c === "f") f += n; } return m > f ? "m" : f > m ? "f" : null; };
  const classOfBeing = (b) => told.get(b.ref) ?? (b.proform && !b.proform.contested ? b.proform.cls : null) ?? proformEvidence(b) ?? classOfWords((b.forms ?? []).flatMap(([f]) => String(f).split(" ")));
  // the class of a being WITH ITS REASON, for the engine's voice (engine.setClassOf): what the user settled, the book's own decided pro-form, the pro-forms the thread attached, the given-name prior (its source and how often it has been right)
  const classWhy = (b) => {
    const t = told.get(b.ref); if (t) return { cls: t, source: "told", text: "you settled it" };
    if (b.proform && !b.proform.contested && (b.proform.cls === "m" || b.proform.cls === "f")) return { cls: b.proform.cls, source: "pro-forms", text: "the pronouns that name it" };
    const pe = proformEvidence(b); if (pe) return { cls: pe, source: "pro-forms", text: "the pronouns the thread attached to it" };
    const words = (b.forms ?? []).flatMap(([f]) => String(f).split(" ")), c = classOfWords(words);
    if (c === "m" || c === "f" || c === "x") { const w = genderWhy(words); return { cls: c, source: w?.source ?? "name prior", text: w?.reliability?.text ?? null }; }
    return { cls: null };
  };
  engine.setClassOf(classWhy);
  // a role the thread filled with a pronoun ("She lives in the village") is matched to the question's name by the referent the pronoun settles to, not by the word "she" (the referent rule); an open pronoun matches no one
  engine.setPronounResolver((node) => {
    const dot = node.indexOf("."), o = Number(node.slice(1, dot < 0 ? undefined : dot)), row = dot < 0 ? null : engine.S.rowsOf.get(o)?.rows?.find((r) => r.id === Number(node.slice(dot + 2)));
    const F = row ? featsOf(row.feats) : null, info = row ? pronounInfo(F, o, row) : null;
    // a THING's pronoun ("it") has no class to choose by (pronounInfo answers only he, she, they): it stands for what the cast already bound it to, where it
    // bound it. Found 2026-12-04: "The clerk did not sign it" was bound to the budget and still matched no question about the budget.
    const thing = row && row.upos === "PRON" && F.PronType === "Prs" && F.Person === "3" && F.Gender === "Neut" ? cast?.mentionOf?.[`${o}.${row.id}`] ?? null : null;
    // where this thread has nobody to offer at all (a "he" whose only candidate is not a name: "The farmer sold a horse. He ..."), the reading chain's join stands
    const chained = row && (!info || (!info.ref && !info.candidates?.length)) ? chainBound?.bound?.find((b) => b.order === o && b.id === row.id)?.ref ?? null : null;
    const ref = info && !info.open && info.ref ? info.ref : thing ?? chained;
    return ref ? (engine.S.refByRef.get(ref)?.forms ?? []).map(([f]) => f) : [];
  });
  const placeOnly = (ref) => { const uses = engine.S.framesOfRef?.get(ref) ?? []; return uses.length > 0 && uses.every((u) => u.label === "adhikaraṇa"); };
  const listOr = (xs) => (xs.length < 2 ? xs[0] ?? "" : `${xs.slice(0, -1).join(", ")} or ${xs.at(-1)}`);
  const pronounInfo = (F, order, row = null) => {
    const cls = F.Gender === "Masc" ? "m" : F.Gender === "Fem" ? "f" : F.Number === "Plur" && !F.Gender ? "x" : null; if (!cls || F.Person !== "3" || F.PronType !== "Prs") return null;
    // a personal pronoun is never another argument of its own verb ("He gave the apples to Jonathan": he is not Jonathan): the names its clause already holds are not candidates (read from the rows, the clause's own head)
    const coArgs = new Set(row ? (engine.S.rowsOf.get(order)?.rows ?? []).filter((r) => r !== row && r.head === row.head && r.upos === "PROPN").map((r) => cast?.mentionOf?.[`${order}.${r.id}`]).filter(Boolean) : []);
    const names = (cast?.referents ?? []).filter((b) => b.kind === "name" && b.first <= order && !placeOnly(b.ref) && !coArgs.has(b.ref));
    // "they" is mostly a group or a thing (16% and 13% of the time it is the one named person in the window, CorefUD gold): it is bound only to a being the user TOLD is "they", never guessed, and left unbound otherwise
    if (cls === "x") { const sure = names.filter((b) => classOfBeing(b) === "x"), c = (xs) => xs.map((b) => ({ ref: b.ref, label: b.forms[0][0] })); return sure.length === 1 ? { cls, open: false, ref: sure[0].ref, candidates: c(sure), via: told.has(sure[0].ref) ? { source: "you told me" } : { source: "told", text: genderWhy((sure[0].forms ?? []).flatMap(([f]) => String(f).split(" ")))?.reliability?.text ?? null } } : sure.length > 1 ? { cls, open: true, ref: null, candidates: c(sure) } : null; }
    const fits = names.filter((b) => { const c = classOfBeing(b); return c == null || c === cls; }), sure = fits.filter((b) => classOfBeing(b) === cls);
    // evidence in tiers: the class is known (settled, a pro-form, a table) > a giver says it is a person > nothing is known; the best non-empty tier decides, and only a tie inside it is open
    const known = fits.filter((b) => givenPersons.has(b.ref));
    if (!sure.length && known.length === 1) return { cls, open: false, ref: known[0].ref, candidates: [{ ref: known[0].ref, label: known[0].forms[0][0] }] };
    const cand = (xs) => xs.map((b) => ({ ref: b.ref, label: b.forms[0][0] }));
    // what the decision rested on, for the reply to show: what the user settled, a pro-form the thread attached, or the name prior with its source and its measured reliability
    const viaOf = (b) => { if (told.has(b.ref)) return { source: "you told me" }; const wd = (b.forms ?? []).flatMap(([f]) => String(f).split(" ")); const e = genderWhy(wd); return e?.gender ? { source: e.source, word: e.word, text: e.reliability?.text ?? null } : { source: "the thread's own pronouns" }; };
    // what the user SAID outranks what a table leans: of several beings the thread holds as "she", the one the user settled is the one
    const said = sure.filter((b) => told.has(b.ref)); if (sure.length > 1 && said.length === 1) return { cls, open: false, ref: said[0].ref, candidates: cand(said), via: { source: "you told me" } };
    if (sure.length === 1) return { cls, open: false, ref: sure[0].ref, candidates: cand(sure), via: viaOf(sure[0]) };
    // two it could be, and the sentence just before was about one of them as its subject: that one ("Anna is a doctor. She lives in Paris.")
    const carried = (xs) => { const prev = row ? parse.find((p) => p.order === order - 1) : null, subj = prev?.rows.find((r) => String(r.deprel).startsWith("nsubj") && r.upos === "PROPN"), ref = subj ? cast?.mentionOf?.[`${prev.order}.${subj.id}`] : null; return ref && !givenAt.has(prev.order) && xs.some((b) => b.ref === ref) && !prev.rows.some((r) => r !== subj && r.upos === "PROPN" && !["compound", "flat", "flat:name"].includes(r.deprel) && xs.some((b) => b.ref === cast?.mentionOf?.[`${prev.order}.${r.id}`] && b.ref !== ref)) ? { cls, open: false, ref, candidates: cand(xs), via: { source: "the subject of the sentence before" } } : null; };
    if (sure.length > 1) return carried(sure) ?? { cls, open: true, ref: null, candidates: cand(sure) };
    if (fits.length === 1) return { cls, open: false, ref: fits[0].ref, candidates: cand(fits), via: { source: "the only one it could be" } };
    if (!fits.length) return { cls, open: false, ref: null, candidates: [] };
    return carried(fits) ?? { cls, open: true, ref: null, candidates: cand(fits) };
  };
  // WHERE WE ARE is a projection of this conversation's own log entries (where.mjs): each is written to pharos as it happens and applied to the projection, and nothing about "what we are talking about"
  // is held anywhere else. With no log (a test), the same entries are applied without being written.
  const where = makeProjection(); let wrote = 0; const memory = makeMemory({ turns: () => where.turns() });
  const record = (kind, body) => {
    const entry = { kind, body: { thread: id, ...body } };
    if (log) { try { weaveEntry(log, { cell: WHERE_KINDS[kind], kind, addr: `${id}:${kind}${++wrote}`, body: entry.body }); } catch { /* the record is additive; a miss never blocks an answer */ } }
    where.apply(entry); return entry;
  };
  const remember = (name, { cls = null, outside = true, part = "answered" } = {}) => {
    if (!name) return; const sex = cls === "female" ? "f" : cls === "male" ? "m" : cls ?? classOfWords(String(name).split(" "));
    record("mention", { at: where.position(), name, cls: sex, part, outside });
  };
  let lastTopic = null;                 // what the chat was last telling the user about: { name, sentences, next } ("say more" goes on about it)
  let asked = null;                     // a question the chat put to the user and is waiting on (mechanic 7): { kind, question, rows, row } — the next fragment is its answer
  let lastAct = null;                   // { claim, orders, dependents }: what the chat took the last message to be, and what was built on it
  const withdrawn = new Set();          // orders of sentences the speaker took back: never an answer
  // a sentence is yours to be quoted back only if you said it and have not taken it back (a withdrawn one used to be quoted as "what you told me")
  const notYours = (o) => givenAt.has(o) || withdrawn.has(o);
  // A LATER SENTENCE THAT GOES AGAINST AN EARLIER ONE IS NEVER TAKEN SILENTLY (engine.revisions: the same action, affirmed once and denied once; the owner,
  // 2026-12-08: "Yes, wire it"). The later one is gone by, as before; the earlier one is said beside it, when the later is told and whenever an answer rests on it.
  const wasSaid = (rests) => (engine.S.ready ? engine.revisions({ skip: withdrawn }).filter((x) => !givenAt.has(x.order) && !givenAt.has(x.by) && (rests.has(x.by) || rests.has(parse[x.by]?.text))).map((x) => ({ order: x.order, text: parse[x.order]?.text })).filter((x) => x.text).at(-1) ?? null : null);
  // FOR-WHOM RECONCILE (reconcile.mjs): "a later sentence goes against an earlier one" is not pasted over — it is WORKED IN with a reconcile
  // verdict (absorbed / whom_change / added / rejected), folded into the trace so a correction is auditable. built from the folded frames.
  let oppositeTies = null; Promise.resolve(wordTies()).then((f) => (oppositeTies = f)).catch(() => {});
  const oppositeOf = (a, b) => { if (!oppositeTies || !a || !b || a === b) return false; for (const pos of ["verb", "adj"]) { try { if (oppositeTies([[pos, a, b]])[`${pos}|${a}|${b}`]?.r === "opposite") return true; } catch { /* no WordNet */ } } return false; };
  const reconcileStep = (oldOrder, laterFrom) => {
    const factOf = (order) => { const f = (engine?.S?.frames ?? []).filter((x) => x.order === order).at(-1) ?? {}; const p = parse.find((x) => x.order === order); const roles = (f.roles ?? []).slice(0, 2).map((r) => r.head ?? r.form ?? "?");
      return { rel: f.kriya ?? "say", a: roles[0] ?? "", b: roles[1] ?? "", neg: !!(f.neg), giver: "presented", witness: p ? `${id}#${p.offset}-${p.offset + Math.max(1, String(p.text ?? "").length)}` : `told#${order}-${order + 1}` }; };
    const laterOrder = parse.slice(laterFrom).map((p) => p.order).sort((a, b) => a - b).at(-1) ?? oldOrder;
    const rb = reconcile({ held: [factOf(oldOrder)], correction: factOf(laterOrder), opposite: oppositeOf });
    return { step: "reconcile", state: rb.state, ...(rb.superseded ? { superseded: [oldOrder] } : {}), ...(rb.why ? { why: rb.why } : {}) };
  };
  const withEarlier = (shown, from, asked) => {
    if (!shown) return shown;
    const rests = new Set(asked ? (shown.evidence ?? []).flatMap((e) => [e.order, e.text]).filter((x) => x !== null && x !== undefined) : Array.from({ length: parse.length - from }, (_, i) => from + i));
    const old = rests.size ? wasSaid(rests) : null;
    if (!old || String(shown.text).includes(old.text)) return shown;
    const evidence = [...(asked ? shown.evidence ?? [] : []), { order: old.order, text: old.text }], trace = [...(shown.trace ?? []), { step: "said_earlier", order: old.order }, reconcileStep(old.order, from)];
    return asked ? { ...shown, text: `${shown.text} Earlier you told me: ${quote(old.text)} I'm going by what you said later.`, evidence, trace }
      : { ...shown, type: "read", handled: true, gap: null, voice: null, mark: null, text: `Noted. Earlier you told me: ${quote(old.text)} I'll go by what you've just said.`, evidence, cites: [{ label: "what you told me" }], trace };
  };
  // THE DISCOURSE LEDGER (discourse.mjs): one record per message the user typed, written when the turn ends: what it was taken as, the steps taken, the reply, and what the chat HELD before and after. Nothing new is decided
  // here: it is a reading of state that exists, so the conversation can be audited (the Discourse panel, /api/discourse).
  const markLog = [], ledger = [];
  // A MODEL'S THOUGHT (thoughts.mjs): after a reply has gone out, a small model nominates the KIND of the person's next message. It is kept as a guess at the lowest standing, written to the log, and graded
  // later from the next message's own marks (read off the ledger, never stored). Nothing waits for it, and no model, a refused answer or an error leaves no thought, never a guess.
  const expectations = {}; let thinking = Promise.resolve();
  const think = thinker === undefined ? (modelName() ? expectNext : null) : thinker;
  // THE WEB (web.mjs): a search sidecar that asks DuckDuckGo, Bing, Brave and Yahoo through libraries, and reads the pages. On only where the launcher turns it on (FOLD_WEB=1), so a test never reaches the network; every call
  // asks the privacy door first (privacy.mjs `web`), which the person can switch off by name.
  const PVweb = process.env.FOLD_NET && process.env.FOLD_WEB === "1" ? (await import("./privacy.mjs")).web : null;
  const webDoor = web !== undefined ? web : process.env.FOLD_WEB === "1" ? makeWeb({ gate: (kind, what, ids) => (PVweb ? PVweb(what, kind, ids) : { ok: true }) }) : null;
  // THE PERSON'S OWN SOURCES (own-sources.mjs, typed in Settings: a site, a search address, files, a database, a log): asked beside Wikipedia, and what they give goes first. A test passes its own list.
  const PVown = process.env.FOLD_NET ? (await import("./privacy.mjs")).own : null;
  const ownNow = () => (own !== undefined ? (typeof own === "function" ? own() : own) : PVown ? PVown() : []);
  webDoor?.warm?.();
  const OPEN_ASKS = ["describe", "which", "antecedent", "referent", "act", "code"];   // the kinds of question the chat itself puts to the person
  let thoughtStop = null;
  const thinkAbout = (n) => {
    // WHERE THE THREAD ALREADY KNOWS, NO MODEL IS ASKED: when the chat has just put a question to the person, the next message is the answer to it (a fragment). That is read from the thread's own open question, and it is
    // graded in the same record as the model's guesses, so the two can be compared (measured on a dev set 2026-12-09: the small model got 0 of 6 of exactly these).
    if (asked && OPEN_ASKS.includes(asked.kind)) { expectations[n] = { kind: "fragment", by: "what I asked you", mechanical: true, at: now().toISOString() }; if (log) { try { weaveEntry(log, { cell: "SIG·Pattern", kind: "expectation", addr: `${id}:x${n}`, body: { thread: id, turn: n, kind: "fragment", by: "what I asked you", standing: "expected", about: "the kind of the next message" } }); } catch { /* the log is additive */ } } return; }
    if (!think) return;
    // a message whose every sentence the person took back is not handed to the model as "the person said": the model is handed only what stands (mouth-told.test.mjs)
    const takenBack = (e) => e.after.facts > e.before.facts && Array.from({ length: e.after.facts - e.before.facts }, (_, i) => e.before.facts + i).every((o) => withdrawn.has(o));
    // A THOUGHT IS A PREDICTION OF THE NEXT MESSAGE: one that is not delivered before that message arrives is no prediction, so it is cancelled when the message comes (turn() below), and what the model
    // is handed is read when it is about to be asked, not when the thought was queued: a message taken back in between must not be handed over
    const stop = new AbortController(); thoughtStop = stop;
    // the reply goes out first (found live 2026-12-09: the thought, asked of the same small model as the reply's own checks, made the reply wait for it): the model is asked on a later turn of the loop
    thinking = thinking.then(() => new Promise((ok) => setImmediate(ok))).then(async () => {
      try {
        if (stop.signal.aborted) return;
        const recent = ledger.slice(Math.max(0, n - 3), n).filter((e) => !takenBack(e)).map((e) => ({ said: e.message, replied: e.reply.text, unanswered: e.reply.handled === false }));
        if (!recent.length) return;
        const r = await think(recent, { signal: stop.signal });
        if (stop.signal.aborted) return;
        if (!r?.kind) return;
        expectations[n] = { kind: r.kind, by: r.by ?? null, at: now().toISOString() };
      if (log) { try { weaveEntry(log, { cell: "SIG·Pattern", kind: "expectation", addr: `${id}:x${n}`, body: { thread: id, turn: n, kind: r.kind, by: r.by ?? null, standing: "possible", about: "the kind of the next message" } }); } catch { /* the log is additive */ } }
      } catch { /* no thought is no guess: nothing waits for it */ }
    });
  };
  // AN ANSWER A GIVER LICENSED IS A CLAIM THE PERSON CAN PUSH BACK ON (outcomes.mjs): it is written to the log with the marks of the ask and the giver; the next message is a verdict on it (a push-back is explicit,
  // a message that goes on is weaker). What was pushed back on is withdrawn and never given again in this thread. `given: lastRef` = { turn, sig, door, name, label, id, claim, orders, candidates, judged }.
  const rejected = new Set();
  let outcomeBook = OUT.bookOf([]); try { if (log) outcomeBook = OUT.bookOf(readKinds(log, OUT.KINDS)); } catch { /* an unreadable log remembers nothing */ }
  let lastRef = null, currentQ = null;   // currentQ: the question being answered, so a push-back on its answer can ask it again the other way
  const noteRef = (sig, rec) => { const turn = ledger.length + 1; lastRef = { turn, sig, reading: "name", question: currentQ, register: rec.door === "own" ? "own" : "world", ...rec, judged: false }; outcomeBook.add(`${id}:${turn}`, { sig, reading: "name", door: rec.door, label: rec.label });
    if (log) { try { weaveEntry(log, OUT.answeredEntry(id, turn, { sig, reading: "name", door: rec.door, label: rec.label, id: rec.id ?? null, name: rec.name ?? null })); } catch { /* not logged */ } } };
  const judgeRef = (ref, v) => { if (!ref || ref.judged) return; ref.judged = true; outcomeBook.judge(`${id}:${ref.turn}`, v.verdict); if (log) { try { weaveEntry(log, OUT.judgedEntry(id, ref.turn, v.verdict, v.how)); } catch { /* not logged */ } } };
  const sameWords = (a, b) => a.length > 0 && a.length === b.length && a.every((w, i) => w === b[i]);
  // THE QUESTION'S VERB, SAID OTHERWISE ("Who made Claude?" against "Claude was created by Anthropic."). A man looking in his own notes reads "created" as the answer to "made", and a man who finds
  // two notes that say different things under near words says so instead of choosing. The test is the owner's DMD (a difference that makes a difference): the question is asked of the notes under
  // EVERY near verb; if the answers are one and the same, the choice of verb does not matter to the asker and it stands; if they differ, none is picked. The question's own verb is always tried first
  // (this runs only when it found nothing). The near verbs come from a frozen embedder (a codec, never a model that answers); absent, there is no substitution and the trace says why.
  // NEAR MISSES: a verb a little below the bar ("built" at 0.85 against a bar of 0.86) is never a candidate and never votes, but when the answer under it differs, the chat says it beside the answer (the organ's `band`, standsIn's alsoSays).
  let verbEqP = null;
  const verbEq = () => (verbEqP ??= (async () => {
    if (!verbOrgan) return { gap: "the verb-equivalents organ (native/organs/verb-equivalents.js) is not in this checkout" };
    const embed = verbEmbed ?? (embedMod?.makeEmbedder ? (t) => (sharedEmbedder ??= embedMod.makeEmbedder({ prefix: embedMod.PREFIX })).embed(t) : null);
    if (!embed) return { gap: "no embedder (native/adapters/text/embed-personhood.js is not in this checkout)" };
    try { return { E: verbOrgan.makeVerbEquivalence({ embed, reference: verbOrgan.referenceVerbs(pr.posPrior) }) }; } catch (e) { return { gap: String(e?.message ?? e).slice(0, 120) }; }
  })());
  let codeRouterP = null;
  // the unit's text as the index embeds it ("search_document: <name>. <what it says it does>"): the codec's own prefix and the repeated name are not the function's words
  const plainWords = (raw, name) => { let t = String(raw).split("\n")[0]; if (t.startsWith("search_document:")) t = t.slice("search_document:".length).trim(); if (t.startsWith(`${name}.`)) t = t.slice(name.length + 1).trim(); return trimEnd(t, " \t.:").slice(0, 110); };
  const codeHint = async (text) => {
    try {
      codeRouterP ??= Promise.resolve(codeRouter !== undefined ? codeRouter : codeRoute?.makeRouter ? codeRoute.makeRouter({}) : null);
      const router = await codeRouterP; if (!router?.score) return null;
      const sc = await router.score(String(text ?? "")); if (!(sc.unitSim >= CODE_ROUTE_T)) return { data: false, score: +sc.unitSim.toFixed(3) };
      let words = null; try { words = router.describe ? router.describe(sc.nearest.name) : null; if (words == null && codeMeaning?.INDEX_DIR) { const file = `${codeMeaning.INDEX_DIR}/units.jsonl`; const row = (await import("node:fs")).readFileSync(file, "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l)).find((r) => r.name === sc.nearest.name); words = row ? codeMeaning.textOfUnit(row) : null; } } catch { words = null; }
      return { data: true, mark: "code-request", score: +sc.unitSim.toFixed(3), nearest: sc.nearest, words: words ? plainWords(words, sc.nearest.name) : null };
    } catch { return null; }   // no index, no embedder: no offer, the refusal stands
  };
  async function standInFor(q, qv, qNeg) {
    const veq = await verbEq(); if (veq.gap) return { step: { step: "verb_stand_in", ran: false, gap: veq.gap } };
    const pool = [...(engine.S.verbs ?? [])].filter((v) => v && v !== qv);
    let eq; try { eq = await veq.E.equivalents(qv, pool, { band: verbOrgan.DIALS?.nearMissSigma?.value ?? 0 }); } catch (e) { return { step: { step: "verb_stand_in", ran: false, gap: `the embedder could not be reached (${String(e?.message ?? e).slice(0, 80)}): no verb was substituted` } }; } finally { sharedEmbedder?.save?.(); }
    const near = eq.map((x) => ({ verb: x.verb, similarity: x.similarity, ...(x.near_miss ? { near_miss: true } : {}) }));
    if (!eq.some((x) => !x.near_miss)) return { step: { step: "verb_stand_in", ran: true, asked: qv, near, verdict: "none", note: "no verb the thread uses says the same thing as it" } };
    const heard = new Map();
    const answerFor = async (v) => { const r = await engine.answer(q, { polarity: true, neg: qNeg, skip: withdrawn, verb: v }); const top = r.answers?.[0]; if (!top || top.pronounOnly) return null; heard.set(v, r); return top.confirms ? ["yes"] : top.answer.map((x) => x.text); };
    const g = await verbOrgan.standsIn(eq, answerFor);
    return { g, heard, step: { step: "verb_stand_in", ran: true, asked: qv, near, verdict: g.verdict, ...(g.chosen ? { read_as: g.chosen.verb, similarity: g.chosen.similarity, agreed: g.agreeing, ...(g.alsoSays?.length ? { also: g.alsoSays } : {}) } : {}), ...(g.verdict === "other" ? { answers: g.answers.map((x) => ({ verb: x.verb, answer: x.answer })) } : {}) } };
  }
  let msgN = 0;
  const langThreads = new Map();        // stem -> makeLangThread(...): one fold per other language the gate placed
  const langTold = new Map(), rendered = new Map();   // what was told in each language, and each sentence's checked English rendering
  let pending = null;                   // { gap, args, question }: the last question no door has filled yet
  let chain = Promise.resolve();        // one message at a time: a slow lookup must not let the next message overtake it (found 2026-11-23)
  const belief = beliefGraph(); let turnRead = null, turns = 0, logGap = null;
  const logParses = async () => {
    const mine = turnRead; turnRead = null; const batch = new Map(reads); reads.clear(); turns++;
    if (!log || !batch.size) return;
    try {
      let taken = null;
      if (mine && parse.length > mine.from) {
        try {
          // janus finds pharos by this address (as the second eye sets it)
          if (process.env.PHAROS_REPO || process.env.PHAROS_HOME) process.env.PHAROS_LIB ??= pathToFileURL(path.join(process.env.PHAROS_REPO ?? process.env.PHAROS_HOME, "lib", "pharos.mjs")).href;
          const cut = await (CLAUSES ??= import(pathToFileURL(path.join(process.env.JANUS_HOME || path.join(import.meta.dirname, "..", "..", "janus"), "native", "organs", "clauses.mjs")).href));
          const who = beings(parse, cast); taken = belief.take(parse.slice(mine.from).flatMap((p) => eotClaims(cut.clausesOf, who, p)));
        } catch (e) { CLAUSES = null; taken = { gap: "no_claims", detail: String(e?.message ?? e).slice(0, 200) }; }
        reads.clear();   // cutting the claims reads nothing new that is not already in this turn's batch
      }
      if (!taken && mine?.language && mine.language !== "eng") taken = { gap: "belief_not_measured_in_this_language" };
      await writeParses(log, { thread: id, turn: turns, reader: read0.by ?? "the English reader", message: mine?.message ?? null, reads: batch, steering: mine?.steering ?? null, belief: taken });
    } catch (e) { logGap = String(e?.message ?? e).slice(0, 200); console.error("parse log:", logGap); }
  };
  const serial = (fn) => (...args) => { const run = chain.then(async () => { try { return await fn(...args); } finally { recordParses(); } }); chain = run.then(logParses, logParses); return run; };

  const refold = async () => {
    const h = sha(text); if (h === folded) return;   // cached at the current state: an unchanged thread is not folded again
    const whole = mereologyBuilder(text); for (const p of parse) whole.add(p);
    cast = referentsInOrder(parse, { commonNoun, genderOf });
    chainBound = await bindFromChain(parse.filter((p) => !givenAt.has(p.order)), cast, {   // what the person told: a page a giver supplied is not run through the chain
       dir: path.join(process.env.CHAT_PHAROS_DIR ?? path.join(os.tmpdir(), "fold-chat"), "who") });
    await engine.ingest(text, { parse, mereology: whole.finish(), cast, proforms: proformsOfParse(parse), timing: {}, parseBy: parser.by ?? null, sentences: parse.map((p) => ({ text: p.text, offset: p.offset, order: p.order })), gaps: [] }, { chapters: [] });
    engine.S.ready = true; folded = h;
  };

  /** say(statement) → { type: "read", text, facts, referents } : read into the fold, in order */
  async function say(statement, { given = null } = {}) {   // `given`: the sentence comes from a giver (Wikidata), not from the user
    const t = String(statement ?? "").trim(); if (!t) return null;
    const base = text ? text.length + 2 : 0; text = text ? `${text}\n\n${t}` : t;
    const first = parse.length, requests = [];
    for (const c of together(splitSentences(t, { abbreviations: abbr(t) }))) {
      const rows = parser.rowsOf(c.text) ?? []; if (!rows.length) continue;
      // an imperative (Mood=Imp, no subject of its own) is a REQUEST, not a fact: it is not read into the fold
      const root = rows.find((r) => r.head === 0 && r.upos !== "PUNCT");
      if (isRequest(rows, root)) { requests.push(c.text); continue; }
      if (given) givenAt.set(parse.length, given);
      parse.push({ order: parse.length, offset: base + c.offset, text: c.text, rows });
    }
    if (parse.length === first) { text = base ? text.slice(0, base - 2) : ""; return (last = { type: "read", handled: true, text: `That reads as a request (${quote(requests[0] ?? t)}), and I can't act on requests: I only read what you tell me and answer questions from it.`, facts: [], referents: [], sentences: 0, requests }); }
    await refold();
    const S = engine.S, EN = engine.EN;
    const facts = S.frames.filter((f) => f.order >= first).map((f) => ({ action: f.form, neg: !!f.neg, order: f.order, roles: f.roles.filter((g) => engine.KARAKAS.includes(g.label)).map((g) => ({ role: EN[g.label] ?? g.label, text: S.rowsOf.get(f.order) ? phrase(f.order, g) : g.head })) }));
    const referents = [...new Set(parse.slice(first).flatMap((p) => p.rows.map((r) => cast.mentionOf[`${p.order}.${r.id}`]).filter(Boolean)))].map((ref) => ({ ref, label: S.refByRef.get(ref)?.forms?.[0]?.[0] ?? ref, kind: S.refByRef.get(ref)?.kind ?? "name" }));
    const asked = requests.length ? `That reads as a request (${quote(requests[0])}), and I can't act on requests: I only read what you tell me and answer questions from it.` : null;
    const heard = parse.length - first;
    const out = { type: "read", handled: true, text: !heard ? asked : facts.length ? (asked ? `Noted. (I set aside ${quote(requests[0])}: it reads as a request, which I can't act on.)` : "Noted.") : "Noted, though I found no action in it to hold.", facts, referents, sentences: heard, requests };
    return given ? out : (last = out);
  }

  // the phrase a role filler covers, as the thread's own words (the span in the thread text)
  const phrase = (order, g) => { const sp = g.span; return sp ? engine.clip(sp, 160) : g.head; };

  /** ask(question) → { type, text, evidence, trace, ... } : answered from the fold; `handled: false` carries a typed gap */
  async function ask(question, opts = {}) {
    const q = String(question ?? "").trim(); await refold(); currentQ = q;
    const S = engine.S, trace = [], calls = [], introduced = [], cites = [];
    const tool = async (name, args, fn) => { const out = await fn(); calls.push({ name, args, result: brief(out) }); return out; };   // every tool call is recorded and shown
    const qRows = parser.rowsOf(q) ?? [], lemma = (r) => String(r.lemma ?? r.form ?? "").toLowerCase();
    // WHAT THE QUESTION DEMANDS OF ITS SOURCE, read from its marks (route.mjs, no model, no network): a time asked of an event not yet over needs a source dated from today on
    const route = routeOf(qRows, { now: now() });
    if (route.demand) trace.push({ step: "route", shape: route.shape, demand: route.demand.kind, from: route.demand.from.toISOString().slice(0, 10), via: route.demand.via });
    const isYou = (r) => (r.upos === "PRON" && featsOf(r.feats).Person === "2") || lemma(r) === "u";
    // a name is a chunk: "Marie Curie" is two tokens, the first a compound of the head ("who is Marie Curie?" must look up the whole name, not "Marie")
    const nameChunk = (r) => { let h = r, n = 0; while (h && ["compound", "flat", "flat:name"].includes(h.deprel) && n++ < 4) h = qRows.find((x) => x.id === h.head) ?? h; return qRows.filter((x) => x === h || (x.head === h.id && ["compound", "flat", "flat:name"].includes(x.deprel) && x.upos === "PROPN")).sort((a, b) => a.id - b.id).map((x) => x.form).join(" "); };
    const order = parse.length;
    // the question is probed as the NEXT sentence of the thread (causal): pronouns in it bind against what was said, and it changes nothing
    const probe = referentsInOrder([...parse, { order, rows: qRows }], { commonNoun, genderOf });
    // WHO "HE" IS IN A QUESTION is read off where we are: after "Who is Leo Tolstoy?" the last man named in a Wikipedia page the answer read in is not "he"; the one the transcript is about is.
    const topicName = (r) => {
      const F = featsOf(r.feats); if (r.upos !== "PRON" || F.Person !== "3" || F.PronType !== "Prs" || F.Number === "Plur" || !["Masc", "Fem"].includes(F.Gender)) return null;
      const cls = F.Gender === "Masc" ? "m" : "f";
      return where.focus(cls)?.name ?? null;   // the transcript's focus: the one name standing clear of the others, or the fold's own binding
    };
    // the referent a name stands for: the exact form, else the one name whose forms are made of that name's own words ("Tolstoy" for "Leo Tolstoy"); two such is no binding
    const refNamed = (name) => {
      const words = new Set(String(name).toLowerCase().split(" ")), mine = (cast?.referents ?? []).filter((b) => b.kind === "name" && (b.forms ?? []).some(([f]) => String(f).toLowerCase().split(" ").every((w) => words.has(w))));
      return (cast?.referents ?? []).find((b) => (b.forms ?? []).some(([f]) => String(f).toLowerCase() === String(name).toLowerCase()))?.ref ?? (mine.length === 1 ? mine[0].ref : null);
    };
    const refOf = (r) => { const nm = topicName(r); return (nm ? refNamed(nm) : null) ?? probe.mentionOf[`${order}.${r.id}`] ?? null; };
    for (const name of new Set(qRows.map(topicName).filter(Boolean))) remember(name, { part: "asked" });   // asked about by pronoun is asked about
    // THE QUESTION AS IT LEAVES THE THREAD: a giver never heard this conversation, so a pronoun for someone a GIVER told the chat about goes out as that name ("When did he die?" is asked
    // outside as "When did Leo Tolstoy die?"). Someone only the user spoke of is not looked up: a giver cannot say what was said here.
    let outwardRows = null;
    const outward = () => {
      if (outwardRows) return outwardRows;
      if (!qRows.some((r) => topicName(r))) return (outwardRows = qRows);
      const forms = qRows.map((r) => { const nm = topicName(r); return !nm ? r.form : r.deprel === "nmod:poss" ? `${nm}'s` : nm; });
      return (outwardRows = parser.rowsOf(detok(forms)) ?? qRows);
    };
    // IDEATION: what a reply could say is put forward as candidates, tested by an instrument (janus's organs where they apply), and the
    // standing of each is read back off the log (ideation.mjs). `thought` is that reading, shown with the reply.
    const ideas = [...(opts.actIds ?? [])], idea = (spec) => { const id = ideation.propose(opts.actPremise && spec.door !== "given" ? { ...spec, premises: [...(spec.premises ?? []), opts.actPremise] } : spec); ideas.push(id); return id; };   // what rests on the reading of the message depends on it; a giver's word does not (it stays licensed by the giver)
    let factUnreached = null;
    const done = (r) => { if (factUnreached && r.handled === false && !["source_rate_limited", "rate_limited"].includes(r.gap)) r = { ...r, text: `${r.text} Wikidata, which may hold this, could not be read just now (${factUnreached}).` }; if (r.handled === false && r.research) pending = { ...r.research, question: q }; else if (r.handled && !["meta", "smalltalk", "door"].includes(r.type)) pending = null; return finish(r); };
    const finish = (r) => ({ question: q, ...r, cites: named(r, r.cites ?? (r.from ? [{ label: r.from }] : cites)), ...(introduced.length ? { introduced } : {}), ideaIds: ideas, trace, tools: calls, persona: persona ? { name: persona.name, source: persona.source } : null, thought: ideation && ideas.length ? ideation.view(ideas) : null });
    // A GIVEN IS NEVER ANONYMOUS: a source with a page says when it was read and under what licence, and an answer resting on the user's own words says so and quotes them.
    const named = (r, list) => {
      const out = (list ?? []).map((c) => ({ ...c, ...(c.url && !c.retrieved ? { retrieved: new Date().toISOString() } : {}), ...(!c.license && LICENSES[c.label] ? { license: LICENSES[c.label] } : {}),
        ...(!c.quote ? (() => { const e = (r.evidence ?? []).find((x) => x.given === c.label); return e ? { quote: e.text } : {}; })() : {}) }));
      const told = (r.evidence ?? []).filter((e) => !e.given && e.text);
      if (told.length && !out.some((c) => c.label === "what you told me")) out.push(...told.slice(0, 3).map((e) => ({ label: "what you told me", quote: e.text, ...(e.order !== null && e.order !== undefined ? { id: `message sentence ${e.order + 1}` } : {}) })));
      return out;
    };
    // ---- DOORS: called by hand (/name args) or by the chat itself, because not knowing is the signal (doors.mjs)
    const refByName = (name) => (cast?.referents ?? []).find((b) => (b.forms ?? []).some(([f]) => String(f).toLowerCase() === String(name).toLowerCase()))?.ref ?? null;
    askedNow = qRows.filter((r) => ["VERB", "NOUN", "ADJ"].includes(r.upos)).map(lemma);
    const host = {
      askedWords: () => askedNow, setQid, qidOf: (n) => qids.get(String(n).toLowerCase()) ?? null, call: (name, args) => callDoor(name, args), rejected: (x) => rejected.has(String(x)),
      rowsOf: (s) => parser.rowsOf(s) ?? [],   // the reader for a door that declares a void from a sentence (the code door: a request goes through the same void loop as a question); a door without one takes its earlier path
      kin: (term, name) => { const ref = refByName(name); return ref ? kinAtom({ janus, term, of: ref, facts: kinFacts() }) : { gap: { kind: "unknown_referent" } }; },
      hunt: async () => {
        const v = huntOrgan.voidOfQuestion(outward());
        if (!v.ok) return { ok: false, gap: v.gap?.kind ?? "no_void", text: "That isn't a question I can hunt an answer for.", cites: [] };
        const src = huntSources.wikipediaSource({ ...(getJson ? { getJson } : {}), maxWait: 45000 });
        // ONLY WHAT BEARS ON THE QUESTION IS READ: a whole page parsed sentence by sentence took minutes (seen 2026-12-05). A sentence is read where it holds a
        // word the question asks about besides its anchor, else the anchor; and no more is read once the hunt's time is spent. DECLARED: 80 sentences, 45 s.
        const anchors = (v.anchors ?? []).flatMap((x) => x.tokens ?? []).map((w) => String(w).toLowerCase()), others = qRows.filter((x) => ["NOUN", "PROPN", "VERB"].includes(x.upos)).map((x) => String(x.form).toLowerCase()).filter((w) => w.length > 3 && !anchors.includes(w));
        const wanted = others.length ? others : anchors, began = Date.now(); let readSoFar = 0;
        const bearing = (list) => list.filter((t) => { const low_ = t.toLowerCase(); return wanted.some((w) => low_.includes(w)); }).slice(0, 80);
        const gate = process.env.FOLD_NET ? await import("./privacy.mjs") : null, heldBefore = gate?.heldBack() ?? 0;   // FOLD_NET is set once the privacy door is loaded
        const h = await huntOrgan.huntVoid(v, { sources: [src], budgetMs: 60000, read: (x) => (readSoFar++ < 80 && Date.now() - began < 45000 ? parser.rowsOf(x) ?? [] : []), split: (x) => bearing(splitSentences(x, { abbreviations: abbr(x) }).map((c) => c.text)) });
        const cite = (list) => { const seen = new Set(); return (list ?? []).map((e) => ({ label: "Wikipedia", id: e.section ? `${e.title} · ${e.section}` : e.title, url: e.url ?? null })).filter((c) => !seen.has(c.id) && seen.add(c.id)); };
        // NOTHING WAS READ: never "I read it and found nothing" (found 2026-12-07 with lookups set to local only; the log said sent:false while the reply said it had read Wikipedia)
        if (!h.unique && (gate?.heldBack() ?? 0) > heldBefore) return { ok: false, gap: "held_back_by_privacy", text: "I didn't look it up: this is set to local only, so nothing was read.", cites: [], data: { hunt: h } };
        const sure = settled(h);   // a careful reader checks that nobody else has more behind them before he says it
        if (h.unique && !sure.ok) return { ok: false, gap: "several_fill_the_void", text: sure.text, cites: cite((h.candidates ?? []).flatMap((c) => c.evidence ?? [])), data: { hunt: h, rivals: sure.rivals } };
        // "who" asks for a person: a name the giver knows as something else ("Germany" for "Who discovered penicillin?") is said as what was found, never as the answer
        if (h.unique && know?.person && know?.reference && qRows.some((r) => ["who", "whom"].includes(String(r.lemma ?? r.form).toLowerCase()))) {
          const named = h.answer.answerText ?? h.answer.answer, key = String(named).toLowerCase(), known = await know.reference(key).catch(() => null);
          if (known?.description && !(await know.person(key))) return { ok: false, gap: "relation_not_attested", text: `Wikipedia's sentences point to ${named} (${known.description}), which is not a person, so I won't give it as who.`, cites: cite(h.answer.evidence), data: { hunt: h } };
        }
        if (h.unique) return { ok: true, text: `${h.answer.answerText ?? h.answer.answer}.`, cites: cite(h.answer.evidence), data: { hunt: h }, evidence: (h.answer.evidence ?? []).map((e) => ({ order: null, text: e.sentence, given: "Wikipedia" })) };
        const names = (h.candidates ?? []).slice(0, 3).map((c) => c.answer), listed = names.length > 1 ? `${names.slice(0, -1).join(", ")} and ${names.at(-1)}` : names[0];
        const said = { several_fill_the_void: `More than one thing fits, and Wikipedia doesn't settle which: ${listed}.`, relation_not_attested: `Wikipedia has ${listed} next to those names, but no sentence says how they're related.`,
          nothing_fills_the_void: "I read what Wikipedia has on it and found nothing that says.", source_rate_limited: "Wikipedia asked me to slow down, so I couldn't read it; try again in a minute." }[h.gap?.kind];
        return { ok: false, gap: h.gap?.kind ?? "no_answer", text: said ?? "I couldn't find that out.", cites: cite((h.trail ?? []).filter((t) => t.title)), data: { hunt: h } };
      },
      reason: async (text) => { const p = puzzleOf(text); if (!p) return { ok: false, gap: "not_a_puzzle", text: "That doesn't read as a puzzle I can set up: I look for a list of things and at least two people." }; const o = puzzleThink(p, text); return { ok: o.handled, gap: o.gap, text: o.text, cites: [{ label: "the epistemic reasoner" }] }; },
    };
    // ---- PUZZLES: the reader lists the readings of the text, the reasoner runs each, the one that leaves a single answer holds (organs/puzzle-reader.js, epistemic-core.js).
    // Each reading is put forward as a candidate and tested; the answer rests on the reading that holds, so janus's spiral suspends it if that reading falls.
    const GAP_WORDS = { holding_not_read: "what each of them holds", compound_announcement_not_read: "what they said about each other's knowledge", no_question: "what is being asked", no_items: "the list of things", no_agents: "who the people are" };
    const puzzleThink = (r, text) => {
      const kind = r.read.items.kind ?? "thing", n = r.read.items.items.length, agents = r.read.agents, plural = (k, c) => (c === 1 ? k : `${k}s`);
      trace.push({ step: "puzzle", items: n, agents, readings: r.candidates?.length ?? 0, resolved: r.resolved?.answer ?? null });
      const witness = `${id}:message${order}#0-${Math.max(1, String(text).length)}`, ids = new Map();
      if (ideation) for (const c of r.candidates ?? []) {
        const cid = idea({ label: c.reading, relation: { subject: "the puzzle", verb: "is read as", object: c.reading }, door: "presented", witnesses: [witness] }); ids.set(c.id, cid);
        const by = "the epistemic reasoner (possible worlds, public announcements)", left = c.answers?.length ?? 0;
        ideation.assess(cid, c.standing === "holds" ? { verdict: "supported", method: "deduction", by, basis: `this reading leaves one answer: ${c.answers[0]}`, license: "a puzzle presupposes that its own question has exactly one answer" }
          : c.standing === "refuted" ? { verdict: "refuted", method: "deduction", by, basis: "this reading leaves no answer" } : { verdict: "unresolved", method: "deduction", by, basis: `this reading leaves ${left} answers` });
      }
      if (r.resolved) {
        const holder = (r.candidates ?? []).find((c) => c.id === r.resolved.candidate), steps = holder?.trace ?? [], turns = r.read.turns ?? [];
        if (ideation && ids.has(r.resolved.candidate)) { const a = idea({ label: `the ${kind} is ${r.resolved.answer}`, relation: { subject: `the ${kind}`, verb: "is", object: String(r.resolved.answer) }, door: "induced", premises: [ids.get(r.resolved.candidate)] }); ideation.assess(a, { verdict: "supported", method: "deduction", by: "the epistemic reasoner", basis: "the one answer the supported reading leaves", license: "run over every possible world, not narrated" }); }
        const path = steps.length && turns.length === steps.length ? ` After ${turns.map((t, i) => `${t.agent} said ${t.reply}, ${steps[i].answers} ${plural(kind, steps[i].answers)} ${steps[i].answers === 1 ? "was" : "were"} still possible`).join("; after ")}.` : "";
        return { handled: true, gap: null, text: `${String(r.resolved.answer)[0].toUpperCase()}${String(r.resolved.answer).slice(1)}.${path}` };
      }
      const open = (r.candidates ?? []).filter((c) => c.standing === "open").length, what = r.gap ? `not ${GAP_WORDS[r.gap.kind] ?? r.gap.kind.split("_").join(" ")}` : (r.candidates ?? []).some((c) => c.standing === "holds") ? "but more than one reading holds" : open ? `but ${open} readings leave more than one answer` : "but no reading of it leaves an answer";
      return { handled: false, gap: r.gap?.kind ?? "no_unique_reading", text: `I read ${n} ${plural(kind, n)} and ${agents.length} people (${agents.join(", ")}), ${r.gap ? "but" : ""} ${what}.`.split(" ,").join(",").split("  ").join(" ") };
    };
    let eyed = false;
    const callDoor = async (name, args) => {
      // GROUND FIRST (ground.mjs): a door the chat chose itself is not opened for what the conversation already holds
      if (!opts.door && !String(q).startsWith("/") && process.env.FOLD_GROUND) { const g = groundOf(parser.rowsOf(q) ?? [], parse, { given: notYours }); if (g) { if (!trace.some((t) => t.step === "ground")) trace.push({ step: "ground", held_back: name, about: g.about }); return { ok: false, gap: "in_ground", text: groundGap(g) }; } }
      const working = doors.get(name)?.working?.(args); if (working) opts.onStatus?.(working);   // what a chat app shows while it looks something up
      // a door the chat chose itself gets a second eye, once a message (eye.mjs); one a person called by hand does not
      let out;
      if (!opts.door && !String(q).startsWith("/") && !eyed) { eyed = true;
        const seen = await secondEye({ question: q, mechanical: name, run: doors.call(name, args, host), doors, rowsOf: (x) => parser.rowsOf(x) ?? [], parse, cast, call: (n, a) => doors.call(n, a, host), dir: process.env.CHAT_PHAROS_DIR ?? path.join(os.tmpdir(), "fold-chat") });
        out = seen.door === name ? seen.out : { ...seen.out, took: seen.door }; name = seen.door; if (seen.trace) trace.push(seen.trace);
      } else out = await doors.call(name, args, host);
      if (out.ok && name === "wiki" && out.cites?.[0]?.id) remember(out.cites[0].id);   // an article read in is the scope: its subject is who "he" or "she" is next
      calls.push({ name: `/${name}`, args: { args }, result: out.ok ? brief(out.text) : `gap: ${out.gap}` });
      for (const c of out.cites ?? []) if (!cites.some((x) => x.label === c.label && x.id === c.id)) cites.push(c);
      // what a giver brought back enters the thread AS the giver's (door: given), so it can be pointed at and quoted with its source
      if (out.ok && out.introduce) for (const g of [].concat(out.introduce)) { const read = await say(g.text, { given: g.source }); introduced.push({ ...g, read }); }
      return out;
    };
    let lastOut = null;
    /** one passage of the corpus about a name, when the index is already built (an answer never waits for it to be) and the passage is one that says what something is */
    const fromCorpus = async (name, limit) => {
      if (!corpus || corpus.state().on !== true) return null;
      const r = await corpus.recall(name, { words: askedNow, limit }).catch(() => null), x = r?.ok ? r.passages.find((p) => p.encyclopedic) : null;
      return x ? { title: x.title, text: x.text, evidence: { order: null, text: x.text, given: `the corpus, ${x.title}` }, cite: given(`the corpus, ${x.title}`, { id: x.address, quote: x.text }) } : null;
    };
    const giverJson = getJson ?? fetchJson, sentenceCut = (x) => splitSentences(x, { abbreviations: abbr(x) }).map((c) => c.text);
    // A QUESTION ABOUT THE WORLD, IN A SOURCE'S OWN SENTENCES (source-answer.mjs). Only with a local model, which steers the search; without one the chat looks things up as before.
    // THE BELIEF SYSTEM GAUGES WHICH IS ASKED FIRST, the person's own sources or the world's (the owner, 2026-12-09): the register this conversation has been drawing its answers from, about the names in the question
    // or, failing that, the latest answer that stood (where.register, read off the log). The world first only when that is what the conversation has been drawing on; with nothing yet to say, the person's own first.
    const gauge = () => {
      if (opts.register) return { ownFirst: opts.register === "own", reg: { register: opts.register, source: "your choice", turn: where.position(), by: "choice" } };   // the person said which: that is the standpoint
      const { names, content } = aboutWords(outward()), reg = where.register([...names, ...content]); return { ownFirst: reg?.register !== "world", reg };
    };
    const gaugeStep = (g) => ({ step: "source_belief", asks: g.ownFirst ? "your own sources first" : "the world first", because: g.reg ? (g.reg.by === "choice" ? `you chose ${g.reg.register === "own" ? "your own sources" : "the world"} for this` : `the conversation has been drawing on ${g.reg.register === "own" ? "your own sources" : "the world"} (${g.reg.source ?? "a source"}, message ${g.reg.turn}) ${g.reg.by === "topic" ? "for this" : "most lately"}`) : "nothing yet says where this conversation draws from", register: g.reg?.register ?? null });
    // THE OTHER BINDING, REPORTED AND NEVER MERGED (holographic identity: a name only nominates, the standpoint decides, and the flip is reported). Where the world answered, the person's own sources are LOCAL and free to
    // ask, so what they hold under the name is given beside it; where the person's own answered, the world is not asked (that would send the question off this computer): it is said that it was not, and how to ask.
    // The two are never joined into one sentence, and "the same person" is not decided here: it is the person's own event (re-asking the other way).
    const alternativesFor = async (answeredByOwn) => {
      try {
        if (!answeredByOwn) {
          if (!ownNow().length || !know) return [];
          const alt = await sourceAnswer(q, { rows: outward(), getJson: giverJson, split: sentenceCut, own: ownNow(), ownOnly: true, thought: async () => ({ article: null, kind: "general" }), pick: async () => null, rank: async (_q, i) => i });
          return alt.ok ? [{ register: "own", status: "found", source: alt.source, title: alt.title, quote: alt.quote, url: alt.url ?? null }] : [];
        }
        const PV = process.env.FOLD_NET ? await import("./privacy.mjs") : null;
        return !PV || PV.allowed("wikipedia") || PV.allowed("wikidata") ? [{ register: "world", status: "not_asked", why: "to keep your question on this computer" }] : [];
      } catch { return []; }
    };
    // `ownOnly`: only the person's own sources are asked, and a gap is no reply at all (null): the others come after
    const worldAnswer = async (ownOnly = false, worldOnly = false, identity = false) => {
      if (ownOnly ? !ownNow().length || !know : (!modelName() && !webDoor && !ownNow().length) || !know) return null;
      const g = ownNow().length && !worldOnly ? gauge() : null; if (g) trace.push(gaugeStep(g));
      opts.onStatus?.(ownOnly || g?.ownFirst ? "Looking in your own sources…" : webDoor ? "Looking it up on Wikipedia and the web…" : "Looking it up on Wikipedia…");
      const w = await sourceAnswer(q, { rows: outward(), getJson: giverJson, split: sentenceCut, ...(route.demand ? { ahead: { meets: (rows) => meetsDemand(route.demand, rows), rowsOf: (x) => parser.rowsOf(x) ?? [] } } : {}), ...(webDoor ? { web: webDoor } : {}), ...(ownNow().length && !worldOnly ? { own: ownNow() } : {}), ...(ownOnly ? { ownOnly: true } : {}), ...(identity ? { identity: true } : {}), ...(g && !g.ownFirst ? { ownFirst: false } : {}), ...(getJson ? { getText: null } : {}) });   // a stand-in network is the whole network
      trace.push({ step: ownOnly ? "own_sources" : "source", ok: w.ok, ...(w.ok ? { source: w.source, title: w.title } : { gap: w.gap }), looked: (w.looked ?? []).slice(0, 6) });
      if (ownOnly && !w.ok) return null;
      if (w.ok) { if (!w.own) { lastTopic = { name: w.title }; remember(w.title); }   // the title of a row or a file of the person's own is an address, not a being the conversation is about
        const alternatives = await alternativesFor(!!w.own); noteRef(askSig(), { door: w.own ? "own" : "source", name: w.title, label: w.source, id: w.url ?? null, claim: null, orders: [], register: w.own ? "own" : "world", question: q }); const out = done({ type: "answer", handled: true, from: w.source, voice: "source", own: !!w.own, alternatives, record: w.whole ? w.record : null, text: w.whole ? `From ${w.source}: ${w.quote}` : `From ${w.source}${w.source === "Wikipedia" ? "'s article" : ""}, “${w.title}”: ${w.quote}`, evidence: [{ order: null, text: w.quote, given: w.source }], cites: [given(w.source, { id: w.title, url: w.url, quote: w.quote })] }); last = out; return out; }
      const said = w.gap === "no_dated_sentence" ? `${noLive(true, !!webDoor && !w.web).text}${w.web?.gap === "web_not_installed" ? ` The web search is not installed: ${WEB_SETUP}.` : ""}` : w.gap === "source_rate_limited" ? "Wikipedia asked me to slow down, so I couldn't look. Try again in a minute." : w.gap === "held_back_by_privacy" ? "Your privacy settings keep me from looking that up." : w.gap === "source_unreachable" ? "I couldn't reach Wikipedia." : w.looked?.length ? `I looked (${w.looked.slice(0, 4).map((t) => `“${t}”`).join(", ")}) and found no sentence that answers that.` : "I looked and found nothing on that.";
      return done({ type: "relational", handled: false, gap: w.gap, text: said, cites: [] });
    };
    // the marks of this ask, as a key for the record of how asks like it went (outcomes.mjs): what the reader saw, never what was said
    const askSig = () => { const w = qRows.find((r) => WH.has(lemma(r))), head = qRows.find((r) => r.upos === "PROPN") ?? qRows.find((r) => r.upos === "NOUN"); return OUT.signatureOf({ wh: w ? lemma(w) : "?", cop: qRows.some((r) => r.deprel === "cop"), upos: head?.upos ?? "?", caps: !!head && head.form[0] !== head.form[0].toLowerCase() }); };
    // THE PERSON'S CHOICE OF STANDPOINT (holographic identity: "the other one" is their own event): asked again the way they chose, the choice is appended to the log at this turn (where.register reads it, by cursor), and
    // the answer comes from that register alone. Nothing there leaves the ordinary path to go on.
    if (opts.register === "own" || opts.register === "world") {
      const { names: forcedNames, content: forcedContent } = aboutWords(outward());
      try { record("register", { n: where.position(), names: forcedNames.length ? forcedNames : forcedContent, register: opts.register, by: opts.by ?? "your choice", of: opts.refines ?? null, question: q }); } catch { /* the record is additive */ }
      trace.push(gaugeStep({ ownFirst: opts.register === "own", reg: { register: opts.register, source: "your choice", turn: where.position(), by: "choice" } }));
      const chosen = await worldAnswer(opts.register === "own", opts.register === "world");
      if (chosen?.handled) return chosen;
      trace.push({ step: "chosen_register_empty", register: opts.register, why: `nothing in ${opts.register === "own" ? "your own sources" : "the world"} answered` });
    }
    /** a name the thread has not met: the person door (Wikidata), as a candidate a giver licenses */
    const reference = async (name) => { const r = await referenceCore(name); if (r?.handled && !r.alternatives) r.alternatives = await alternativesFor(false); return r; };
    const referenceCore = async (name) => {
      let out = null; const n0 = parse.length;
      for (const dn of doors.fillers("unknown_referent")) { out = lastOut = await callDoor(dn, name); if (out.ok) { out.door = out.took ?? dn; break; } }
      if (!out?.ok) return null;
      const noted = (claim = null) => noteRef(askSig(), { door: out.door, name, label: out.data?.label ?? out.cites?.[0]?.id ?? name, id: out.data?.id ?? out.cites?.[0]?.id ?? null, claim, orders: Array.from({ length: parse.length - n0 }, (_, i) => n0 + i), candidates: out.data?.candidates ?? [] });
      if (out.door === "wiki") {   // no person record: the article was read into the thread, and its first sentence is the answer
        const page = [].concat(out.introduce ?? [])[0]?.text ?? "", first = splitSentences(page, { abbreviations: abbr(page) })[0]?.text?.trim(), title = out.cites?.[0]?.id ?? name;
        lastTopic = { name: title }; remember(title); noted();
        if (!first) return done({ type: "reference", handled: true, text: out.text, cites: out.cites });
        return done({ type: "reference", handled: true, text: condense(parser.rowsOf(first) ?? [], { name: title, read: (x) => parser.rowsOf(x) ?? [] }).text, evidence: [{ order: null, text: first, given: "Wikipedia" }], cites: out.cites });
      }
      trace.push({ step: "reference", giver: "Wikidata (wbsearchentities + P31)", out: out.data?.label });
      lastTopic = { name: out.data?.label ?? name }; remember(lastTopic.name); { const rr = refByName(out.data?.label ?? name) ?? refByName(name); if (rr) givenPersons.add(rr); }   // the giver said this name is a person: the cast knows it as the label or as the short name the user typed
      let claim = null;
      if (ideation) {
        const c = idea({ label: out.text.slice(0, -1), relation: { subject: out.data?.label ?? name, verb: "is", object: out.text.slice(out.text.indexOf(": ") + 2, -1) || "a person" }, door: "given", giver: `wikidata:${out.data?.id ?? "unidentified"}` });
        ideation.assess(c, { verdict: "supported", method: "deduction", by: "Wikidata (wbsearchentities, instance of human)", basis: "a giver's description of the entity", license: "a named giver's own record: it licenses the claim, it is not witnessed in the thread" });
        claim = c;
      }
      noted(claim);
      const opening = await wikiOpening(giverJson, out.data?.label ?? name, 1, sentenceCut);
      if (!opening) return done({ type: "reference", handled: true, text: out.text, from: "Wikidata", cites: out.cites });
      lastTopic.told = opening.sentences[0];   // the page's own sentence this reply tells: "say more" goes on after it, and does not tell it again
      const told = condense(parser.rowsOf(opening.sentences[0]) ?? [], { name: out.data?.label ?? name, read: (x) => parser.rowsOf(x) ?? [] }).text;
      const held = await fromCorpus(out.data?.label ?? name, 1);
      return done({ type: "reference", handled: true, text: `${out.text} ${told}${held ? `\n\nThe ingested corpus also speaks of this name, in ${held.title}: “${held.text}”` : ""}`, evidence: [{ order: null, text: opening.sentences[0], given: "Wikipedia" }, ...(held ? [held.evidence] : [])], cites: [...out.cites, opening.cite, ...(held ? [held.cite] : [])] });
    };
    // the address of a sentence of the thread: `thread#from-to` (a span of the thread's own text)
    const spanOfOrder = (o) => { const p = parse.find((x) => x.order === o); return p ? `${id}#${p.offset}-${p.offset + Math.max(1, p.text.length)}` : null; };
    /** "who was his wife?": a possessed noun whose owner is in the thread. The candidates are put forward and janus tests them; the
     *  answer is a fact the thread holds, or a typed gap janus names. Returns null when the noun is not a kin term (the caller goes on). */
    const possessed = async (tgt, owner) => {
      const term = lemma(tgt), ref = refOf(owner), being = ref ? S.refByRef.get(ref) : null;
      const known = !!being && (probe.referents.find((x) => x.ref === ref)?.first ?? order) < order;
      trace.push({ step: "possession", term, owner: owner.form, bound: ref, known });
      if (!known) return done({ type: "identity", handled: false, gap: "no_antecedent", text: owner.upos === "PRON" ? "I don't know who you mean: nothing said so far gives that pronoun someone to point to." : `I haven't been told about ${owner.form}.` });
      if (!janus?.on || !ideation) return null;   // no janus mounted: the old paths run, and the trace says nothing was linted
      const rule = kinRuleOf(janus, term); if (!rule) return null;
      const name = being.forms[0][0], cop = qRows.find((r) => r.deprel === "cop"), copForm = String(cop?.form ?? "is").toLowerCase();
      const sentences = [...(S.sentencesOfRef.get(ref) ?? [])].sort((a, b) => a - b), given = sentences.filter((o) => givenAt.has(o)), told = sentences.filter((o) => !givenAt.has(o));
      // the binding is khora's own reading of the thread, so it is witnessed by the spans where the referent is mentioned (a sentence a giver
      // supplied is a span of the thread too, and the candidate says the door it came through)
      const grounds = { witnesses: [...told, ...given].slice(0, 2).map(spanOfOrder).filter(Boolean), ...(!told.length && given.length ? { giver: `given:${givenAt.get(given[0])}` } : {}) };
      // 1. what the possessor stands for (the cast's binding)
      const bind = idea({ label: `“${owner.form}” stands for ${name}`, relation: { subject: owner.form, verb: "stands for", object: name }, door: told.length ? "presented" : "given", ...grounds });
      ideation.assess(bind, { verdict: "supported", method: "testimony", by: "khora referents-in-order (the cast)", basis: `the cast binds “${owner.form}” to ${name}`, witnesses: grounds.witnesses });
      // 2. the answer the identity route would give if it took the owner for the thing asked about: janus tests it as a fact
      const self = idea({ label: `${name} is ${name}'s ${term}`, relation: { subject: `${name}'s ${term}`, verb: "is", object: name }, door: "induced", premises: [bind] });
      lintKinClaim({ janus, ideation, id: self, fact: { rel: rule.rel, a: ref, b: ref, giver: rule.giver, witness: rule.witness } });
      // 3. what janus's rules (read from the giver's gloss of the term) and the facts the thread holds say
      const atom = kinAtom({ janus, term, of: ref, facts: kinFacts() });
      const some = idea({ label: `${name} has a ${term} the thread names`, relation: { subject: name, verb: `has a ${term}`, object: "someone the thread names" }, door: "presented", premises: [bind] });
      calls.push({ name: "janus.kinship", args: { term, of: name }, result: atom.gap ? `gap: ${atom.gap.kind}` : `${atom.answers.length} answer(s)` });
      if (atom.gap) {
        ideation.assess(some, { verdict: "unresolved", method: "deduction", by: `janus kinship (rule for “${term}” read from ${rule.giver})`, basis: `no giver states a ${rule.rel.split("_")[0]} of ${name} (${atom.gap.kind})`, detail: { gap: atom.gap.kind, opinionFillable: atom.gap.opinionFillable } }, { owner: "janus" });
        // NOT KNOWING IS THE SIGNAL: the gap has a shape, and the doors that declare that shape are tried without being asked
        const shape = atom.gap.kind, fill = doors.fillers(shape), tried = [];
        trace.push({ step: "research", gap: shape, doors: fill });
        for (const dn of fill) {
          const out = await callDoor(dn, `${term} of ${name}`);
          if (!out.ok) { tried.push(out); continue; }
          const names = out.data.answers.map((x) => x.label), got = idea({ label: `${name}'s ${term} is ${names.join(" and ")}`, relation: { subject: `${name}'s ${term}`, verb: "is", object: names.join(" and ") }, door: "given", giver: `wikidata:${out.data.qid}:${out.data.props.join("/")}` });
          // janus takes a kin FACT only from a span of text; a giver's record stands as a claim the giver licenses (the spiral's `licensed`)
          ideation.assess(got, { verdict: "supported", method: "deduction", by: "Wikidata (wbgetentities: claims)", basis: `Wikidata lists ${names.join(" and ")} as ${name}'s ${term}`, license: "a named giver's own record: it licenses the claim, it is not witnessed in the thread" });
          for (const x of [...out.data.answers].reverse()) { setQid([x.label], x.id); remember(x.label, { cls: x.sex }); }   // the very entry the giver listed, so a later "when did she die?" is not about a namesake;   // the person just named can be "she" next; the owner stays in focus behind them
          return done({ type: "kin", handled: true, ref, text: out.text, cites: out.cites });
        }
        const base = `I haven't been told who ${name}'s ${term} ${copForm}`;
        return done({ type: "kin", handled: false, gap: atom.gap.kind, ref, text: tried.length ? `${base}, and I went to look: ${tried.at(-1).text}` : `${base}.`, research: { gap: shape, args: `${term} of ${name}` } });
      }
      return null;
    };

    // a message that is a whole puzzle goes to the reason door
    if (opts.door) { const out = await callDoor(opts.door, q); return done({ type: "puzzle", handled: out.ok, gap: out.ok ? null : out.gap, text: out.text, cites: out.cites ?? [] }); }
    // slash: a door called by hand
    if (q.startsWith("/")) {
      const parts = q.slice(1).trim().split(" ").filter(Boolean), cmd = (parts[0] ?? "").toLowerCase(), rest = parts.slice(1).join(" ");
      trace.push({ step: "slash", door: cmd || "doors" });
      if (!cmd || cmd === "doors" || cmd === "help") {
        const rows = doors.list();
        return done({ type: "door", handled: true, doors: rows, text: ["Doors I can use. A slash calls one by hand. When I can't answer something I try the doors that fill that kind of gap myself, without being asked.", ...rows.map((d) => `${d.usage}: ${d.about}${d.on ? "" : ` (off: ${d.why})`}`), "/research [question]: look again at what I couldn't answer, or at the question you give."].join("\n") });
      }
      if (cmd === "research") { if (rest) return ask(rest, { onStatus: opts.onStatus }); if (pending) return ask(pending.question, { onStatus: opts.onStatus }); return done({ type: "door", handled: true, text: "There's nothing I'm missing right now. When I can't answer something I go and look for it myself." }); }
      const out = await callDoor(cmd, rest);
      return done({ type: "door", handled: out.ok, gap: out.ok ? null : out.gap, text: out.text, cites: out.cites ?? [], ...(out.code ? { code: out.code } : {}), ...(out.detail ? { detail: out.detail } : {}) });   // a door may hand back code (shown as a code block) and its trail (shown behind a collapsed disclosure)
    }
    // a request is acted on when it is about what is not known: an object that is a pronoun (or none) means the open gap; a name the thread has not met is a gap of its own
    if (opts.request) {
      const root = qRows.find((r) => r.head === 0 && r.upos !== "PUNCT");
      // a bare word that is the NAME OF ONE OF MY OWN COMMANDS ("go research it": /research, or a door's name) is the command, not a thing the request is about, whatever class a
      // reader gave it (the neural reader tags "research" there a noun, the object of "go"; the UD codec a verb)
      const isDoorName = (r) => !qRows.some((x) => x.head === r.id) && (lemma(r) === "research" || doors.list().some((d) => d.name === lemma(r)));
      const nominal = qRows.filter((r) => r.id !== root?.id && (r.upos === "PROPN" || r.upos === "NOUN") && !isDoorName(r)), propn = nominal.find((r) => r.upos === "PROPN");
      const pronounObj = qRows.find((r) => r.upos === "PRON" && r.deprel === "obj" && !isYou(r) && featsOf(r.feats).Person !== "1");
      trace.push({ step: "request", about: nominal.length ? nominal.map((r) => r.form).join(" ") : pronounObj ? "the open gap or the last topic" : "going on" });
      // GOING ON. A man who has just told someone about Tolstoy, and is told "say more", says more about Tolstoy: he opens the book and reads on. A request with no thing of its own in it
      // ("say more", "go on", "continue", "tell me more") continues the last topic; "research it" is the open gap if there is one, else the last topic.
      const goOn = async () => {
        if (!lastTopic) return done({ type: "request", handled: false, gap: "no_topic", text: "I haven't told you anything yet to go on about. Ask me something." });
        if (!lastTopic.sentences) {
          const w = await callDoor("wiki", lastTopic.name);   // reads the opening of the article into the thread, as Wikipedia's words
          if (!w.ok) return done({ type: "request", handled: false, gap: w.gap, text: w.text, cites: w.cites ?? [] });
          lastTopic.sentences = splitSentences(w.introduce.text, { abbreviations: abbr(w.introduce.text) }).map((c) => c.text.trim()).filter(Boolean); lastTopic.cites = w.cites;
          lastTopic.next = lastTopic.told ? lastTopic.sentences.indexOf(String(lastTopic.told).trim()) + 1 : 0;   // after the sentence already told (not found: from the start)
        }
        const chunk = lastTopic.sentences.slice(lastTopic.next, lastTopic.next + 2); lastTopic.next += 2;
        if (!chunk.length) return done({ type: "request", handled: false, gap: "nothing_more", text: `That's all I've read about ${lastTopic.name}.`, cites: lastTopic.cites ?? [] });
        // told in short, not in the page's own sentences: furniture (brackets, pronunciations) off, the subject under the name the person already uses; the sentence as the page wrote it stays under Reasoning
        const told = chunk.map((x) => condense(parser.rowsOf(x) ?? [], { name: lastTopic.name, read: (t) => parser.rowsOf(t) ?? [] }).text);
        const out = done({ type: "answer", handled: true, text: told.join(" "), evidence: chunk.map((x) => ({ order: null, text: x, given: "Wikipedia" })), cites: lastTopic.cites ?? [] });
        last = out; return out;
      };
      // "define ephemeral" (the English reader's declared verb): the dictionary is the door that fills it
      if (root && lemma(root) === "define") { const word = qRows.find((r) => r.head === root.id && r.upos !== "PUNCT") ?? qRows.find((r) => r.id > root.id && r.upos !== "PUNCT" && r.upos !== "DET");
        if (word) { const out = await callDoor("define", lemma(word)); return done({ type: "definition", handled: out.ok, gap: out.ok ? null : out.gap, text: out.text, cites: out.cites ?? [] }); } }
      // "tell me about X", "explain inflation": asked for what a source says. "tell me a joke" is not (a thing to be made, "a ...").
      if (root && ["tell", "explain", "describe"].includes(lemma(root)) && nominal.length) {
        const about = qRows.some((r) => r.deprel === "case" && lemma(r) === "about"), made = qRows.some((r) => r.head === root.id && r.deprel === "obj" && qRows.some((d) => d.head === r.id && d.upos === "DET" && ["a", "an"].includes(lemma(d))));
        if ((about || (lemma(root) !== "tell" && !made)) && !groundOf(qRows, parse, { given: notYours })) { const w = await worldAnswer(); if (w) return w; }
      }
      if (!nominal.length && !pronounObj) return goOn();
      if (!nominal.length && pronounObj) { if (pending) return ask(pending.question, { onStatus: opts.onStatus }); if (lastTopic) return goOn(); return done({ type: "request", handled: true, text: "There's nothing I'm missing right now. When I can't answer something I go and look for it myself, so ask me something and I will." }); }
      if (propn && know) { const w = await worldAnswer(); if (w?.handled) return w; const r = await reference(nameChunk(propn)); return r ?? done({ type: "request", handled: false, gap: lastOut?.gap ?? "no_door", text: lastOut?.text ?? "I could not find out." }); }
      const hint = await codeHint(q);
      if (hint?.data) {   // OFFER, never run: the user's yes is the consent
        asked = { kind: "code", sentence: q }; trace.push({ step: "code_offer", mark: hint.mark, score: hint.score, nearest: hint.nearest?.name ?? null });
        return done({ type: "request", handled: false, gap: "code_offered", text: `I can't do that myself, but I can look for code on this machine that might. The nearest thing I know is ${quote(hint.nearest.name)}${hint.words ? ` (${quote(hint.words)})` : ""}. I'd check any code by running it under python3, and I'll ask you for an example first. Want me to look?` });
      }
      return done({ type: "request", handled: false, gap: "act_not_possible", text: `I can look things up and answer from what I'm told, but I can't do that.` });
    }
    // a persona: a question about "you" is answered by the persona's prompt, before any other route (help, small talk, the clock)
    if (persona && qRows.some((r) => WH.has(lemma(r))) && qRows.some(isYou)) {
      const who = `${persona.label ?? persona.name}'s prompt`, cite = [{ label: who }];
      trace.push({ step: "self", giver: who, persona: true });   // persona: true, so the router leaves this reply alone (found 2026-12-10: "who are you?" with a persona on came back as the program's own description)
      // "who are you?" / "what are you?": nothing else nominal in the question, so it asks what the persona IS; "what is your favourite colour?" has a noun of its own
      const asksIdentity = qRows.some((r) => r.deprel === "cop") && !qRows.some((r) => (r.upos === "NOUN" || r.upos === "PROPN") && !isYou(r));
      if (asksIdentity && persona.identity) return done({ type: "self", handled: true, text: `I'm ${persona.identity}.`, cites: cite });
      if (asksIdentity) return done({ type: "self", handled: false, gap: "no_identity_in_prompt", text: "My instructions don't say who I am.", cites: cite });   // never a quotation of the prompt's first lines
      // "What can you do?": a void of its own shape, filled by the prompt's sentences whose subject is the persona and whose verb sits under "can" (the English reader's declared modal)
      const asksCan = qRows.some((r) => r.upos === "AUX" && ["can", "could"].includes(lemma(r))) && qRows.some((r) => lemma(r) === "do");
      if (asksCan) {
        const can = (persona.behaviours?.sample ?? []).filter((b) => (b.modals ?? []).some((m) => m === "can") && !b.negative && !b.conditional);
        if (can.length) {
          const mine = (b) => detok((parser.rowsOf(b.text) ?? []).map((r) => (youRow(r) || (String(r.deprel).startsWith("nsubj") && r.form === persona.name) ? "I" : r.deprel === "nmod:poss" && youRow(r) ? "my" : r.form)));
          const shown = can.slice(0, 4).map(mine);
          return done({ type: "self", handled: true, text: `${shown.join(" ")}${can.length > shown.length ? ` (${can.length - shown.length} more in my instructions.)` : ""}`, evidence: can.slice(0, 4).map((b) => ({ order: null, text: b.text, given: who })), cites: cite });
        }
      }
      if (personaFold && persona.name) {
        const asked = detok(qRows.map((r) => (isYou(r) ? (r.deprel === "nmod:poss" ? `${persona.name}'s` : persona.name) : r.form)));
        const r = await tool("persona.ask", { question: asked }, () => personaFold.ask(asked));
        if (r.handled) return done({ type: "self", handled: true, text: r.text, evidence: (r.evidence ?? []).map((e) => ({ ...e, text: personaOriginal.get(e.text) ?? e.text })), cites: cite });
      }
      return done({ type: "self", handled: false, gap: "not_in_persona_prompt", text: "That isn't something my instructions say.", cites: cite });
    }
    // "what does the corpus say about Aristotle?": the corpus is asked, by name
    { const asksCorpus = qRows.some((r) => lemma(r) === "corpus"), names = outward().filter((r) => r.upos === "PROPN" && lemma(r) !== "corpus").map((r) => r.form).join(" ");
      if (asksCorpus && names && corpus) { const out = await callDoor("corpus", names); trace.push({ step: "corpus", about: names }); return done({ type: "corpus", handled: out.ok, gap: out.ok ? null : out.gap, text: out.text, evidence: out.evidence ?? [], cites: out.cites ?? [] }); } }
    // meta
    if (qRows.some((r) => lemma(r) === "sure")) {
      trace.push({ step: "meta", used: "the last answer" });
      return done(last?.type === "answer" ? { type: "meta", handled: true, text: last.evidence?.length ? `Yes: ${last.evidence[0].text.length ? quote(last.evidence[0].text) : "it rests on what you told me"}.` : "Yes.", evidence: last.evidence } : { type: "meta", handled: true, text: "I have not answered anything I could check yet." });
    }
    const wh = qRows.find((r) => WH.has(lemma(r)) || ["when", "where", "why", "how"].includes(lemma(r)));
    const wordsOf = qRows.filter((r) => r.upos !== "PUNCT").map(lemma), has = (...ws) => ws.some((w) => wordsOf.includes(w));
    const computed = compute(q), calc = computed ?? calculate(qRows);
    if (calc) {
      await tool("calculate", { expression: calc.expression }, () => calc);
      const shown = calc.error ? null : computed ? computed.display : calc.value.toLocaleString("en-US", { maximumFractionDigits: 9 });
      return done({ type: "calculation", handled: true, text: calc.error ? `That's a ${calc.error}, so there is no answer.` : `${shown}.`, from: computed ? computed.by : "arithmetic", ...(computed && releasedOf(computed.by) ? { cites: [{ label: computed.by, id: releasedOf(computed.by) }] } : {}), ...(calc.error ? {} : { calc: { expression: calc.expression, value: shown, by: computed ? computed.by : "the reader's arithmetic" } }) });
    }
    // "help", "help me": a longer message that merely contains the word is about something else
    if ((has("help") && wordsOf.length <= 2) || (has("what") && has("can") && has("you", "u") && has("do"))) { trace.push({ step: "help" }); return done({ type: "help", handled: true, text: helpText() }); }
    if (has("how") && has("you", "u") && wordsOf.length <= 4) return done({ type: "smalltalk", handled: true, text: "I'm a program, so I don't have good days or bad ones, but I'm working." });
    if (wordsOf.length === 1 && WH_ANY.has(wordsOf[0])) return done({ type: "relational", handled: false, gap: "needs_more", text: `${cap(wordsOf[0])} what? Tell me a bit more and I'll try.` });
    // time and place: the clock and the calendar (when-ask.mjs). It speaks only when nothing in the question points elsewhere.
    const when = readWhen(qRows, { now: now() });
    if (when) {
      await tool("clock", { what: when.kind }, () => when.text); trace.push({ step: "time", giver: when.cite?.label ?? "the calendar" });
      return done(organReply({ organ: "when", ...when }));
    }
    // self, without a persona: "who are you?" ("u" is the one alias of "you" the reader cannot tag). What the system IS is code-given, and says so.
    const askedOfYou = (r) => r.deprel === "nsubj" && qRows.some((x) => x.head === r.head && x.deprel === "aux" && ["can", "could", "would", "will"].includes(String(x.lemma ?? x.form).toLowerCase())) && qRows.some((v) => v.id === r.head && ["tell", "explain", "describe", "say"].includes(lemma(v)));
    if (wh && WH.has(lemma(wh)) && qRows.some((r) => isYou(r) && !askedOfYou(r))) {
      trace.push({ step: "self", giver: "the system's own description (code)" });
      return done({ type: "self", handled: true, from: "my own description", text: selfText() });
    }
    // "what does serendipity mean?": a word's meaning, from the dictionary on this machine (no outside call, and a rare word is what a definition is for)
    { const rt = qRows.find((r) => r.head === 0 && r.upos !== "PUNCT"), subj = rt && DEFINE_VERBS.has(lemma(rt)) && wh && lemma(wh) === "what" ? (qRows.find((r) => r.head === rt.id && String(r.deprel).startsWith("nsubj") && !isYou(r) && r.upos !== "PRON") ?? qRows.find((r) => r.head === rt.id && ["compound", "xcomp", "obj"].includes(r.deprel) && r.upos !== "PRON" && r.upos !== "AUX" && !isYou(r) && lemma(r) !== "what")) : null;
      // "what does the word ephemeral mean?" asks about the word named beside "word"
      const mentioned = subj && ["word", "term", "phrase", "expression"].includes(lemma(subj)) ? qRows.find((r) => r.id === subj.id + 1 && !["VERB", "AUX", "PUNCT", "ADP"].includes(r.upos)) ?? null : null;
      const target = mentioned ?? subj;
      if (subj && know) { trace.push({ step: "define", word: lemma(target) }); const out = await callDoor("define", lemma(target)); return done({ type: "definition", handled: out.ok, gap: out.ok ? null : out.gap, text: out.text, cites: out.cites ?? [] }); } }
    // A FACT A GIVER HOLDS AS DATA (givens.mjs): who discovered it, what its capital is, how tall it is, how old someone was, who was born first, when someone's wife died. Asked only about things the
    // user has not spoken of (what was said here is answered from the thread); a giver that does not hold it leaves the question to the ordinary routes.
    const toldWords = () => new Set(parse.filter((p) => !givenAt.has(p.order)).flatMap((p) => p.rows.filter((r) => r.upos === "PROPN" || r.upos === "NOUN").map((r) => String(r.form).toLowerCase())));
    if (know) {
      const rows = outward(), verb = rows.find((r) => r.upos === "VERB" && LIFE_EVENT[lemma(r)] && LIFE_EVENT[lemma(r)] !== "writing"), kin = verb && rows.find((r) => r.head === verb.id && String(r.deprel).startsWith("nsubj") && r.upos === "NOUN");
      const asks = rows.find((r) => ["when", "where"].includes(lemma(r))), owner = kin && rows.filter((r) => r.head === kin.id && r.deprel === "nmod:poss" && r.upos === "PROPN").map((p) => rows.filter((x) => x === p || (x.head === p.id && ["compound", "flat", "flat:name"].includes(x.deprel))).map((x) => x.form).join(" "))[0];
      if (asks && owner && janus?.on && kinRuleOf(janus, lemma(kin)) && !toldWords().has(owner.toLowerCase())) {   // two steps: whose wife, then when that person died
        const who = await callDoor("relation", `${lemma(kin)} of ${owner}`);
        if (who.ok && who.data.answers.length === 1) {
          const x = who.data.answers[0]; setQid([x.label], x.id);
          const when = await callDoor("life", `${LIFE_EVENT[lemma(verb)]} ${lemma(asks)} of ${x.label}`);
          if (when.ok) { remember(x.label, { cls: x.sex }); trace.push({ step: "two_steps", first: `${owner}'s ${lemma(kin)} is ${x.label}`, then: when.text });
            const out = done({ type: "answer", handled: true, text: `${x.label}, ${owner}'s ${lemma(kin)}, ${LIFE_EVENT[lemma(verb)] === "death" ? "died" : "was born"} ${lemma(asks) === "when" ? "on" : "in"} ${when.text}`, cites: [...who.cites, ...when.cites], working: [`${owner}'s ${lemma(kin)}: ${x.label}`, `${LIFE_EVENT[lemma(verb)]} ${lemma(asks)}: ${when.text}`] }); last = out; return out; }
        }
      }
      const fq = factQuestion(rows);
      if (fq && !fq.words.some((w) => toldWords().has(w))) {
        const f = await tool("facts", { kind: fq.kind, about: fq.subject ?? fq.names?.join(", ") }, () => answerFact(fq, { getJson: giverJson, now }).catch((e) => ({ ok: false, gap: String(e?.message ?? e).slice(0, 80) })));
        trace.push({ step: "fact", kind: fq.kind, ok: f.ok, ...(f.ok ? {} : { gap: f.gap }) });
        if (!f.ok && !["giver_has_none", "dates_do_not_settle_it"].includes(f.gap)) factUnreached = f.gap === "HTTP 429" ? "it asked me to slow down" : f.gap;   // the ordinary routes go on; if they cannot answer either, the reply says this
        if (f.ok) {
          if (wh && ["who", "whom"].includes(lemma(wh)) && f.names.length === 1) remember(f.names[0]);
          if (ideation) { const c = idea({ label: trimEnd(f.text, "."), relation: { subject: "the answer", verb: "is", object: trimEnd(f.text, ".") }, door: "given", giver: `wikidata:${f.cites.map((x) => x.id).join("+")}` }); ideation.assess(c, { verdict: "supported", method: "deduction", by: "Wikidata (wbgetentities: claims)", basis: f.working.join("; "), license: "a named giver's own record: it licenses the claim, it is not witnessed in the thread" }); }
          const out = done({ type: "answer", handled: true, text: f.text, cites: f.cites, working: f.working }); last = out; return out;
        }
      }
    }
    // WHAT IS HAPPENING NOW has no source here: an encyclopedia's or a dictionary's sentence is not today's weather or news (DECLARED, English)
    if (wh && !qRows.some((r) => ["PRON", "DET"].includes(r.upos) && ["1", "2"].includes(featsOf(r.feats).Person)) && qRows.some((r) => ["now", "latest", "current", "currently", "today", "tonight"].includes(lemma(r))) && WH.has(lemma(wh)) && !groundOf(qRows, parse, { given: notYours })) {
      return done({ type: "relational", handled: false, gap: "no_live_source", text: "I have no live source, so I can't know what is happening right now." });
    }
    // identity: who/what is X (X a name, a description, or a pronoun the cast binds)
    const copular = qRows.some((r) => r.deprel === "cop");
    // "what is the capital of Japan?" asks about that capital, not what the word means: a noun held to a name by a complement is a question of fact
    const ofName = wh && lemma(wh) === "what" && qRows.some((n) => n.upos === "NOUN" && qRows.some((c) => c.head === n.id && c.deprel === "nmod" && c.upos === "PROPN"));
    if (wh && WH.has(lemma(wh)) && copular && !ofName) {
      // the thing asked about is the predicate nominal, never a possessor inside it: in "who was his wife?" it is "wife" (whose owner is
      // "his"), not "his". (Found 2026-11-23: the first nominal was taken, so the question was answered as "who is he?": "tolstoy".)
      const nominals = qRows.filter((r) => r !== wh && NOMINAL.has(r.upos) && (r.upos !== "PRON" || featsOf(r.feats).Person === "3" || featsOf(r.feats).Person === undefined));
      // a title hung on a name ("king Leopold": UD nmod:desc, which the Stanza reader writes) is not what is asked about; the name is. (The owner, 2026-12-05: asked who king Leopold is, it named the King of Cambodia.)
      // nor a noun that only describes another ("locker" in "my locker code" says which code: the thing asked about is the code)
      // and not a noun that hangs under another nominal of the question ("Contracts" in "the Amount of Contracts row 7": the neural reader makes "row" the head, "Amount" its compound and "Contracts"
      // an nmod of that: found asking row 7, the thing asked about was "Contracts", whose told sentences are every row's): the head of the phrase is what is asked about
      const underNominal = (r) => nominals.some((h) => h.id === r.head);
      const tgt = nominals.find((r) => !underNominal(r) && r.deprel !== "nmod:poss" && r.deprel !== "nmod:desc" && r.deprel !== "compound") ?? nominals.find((r) => r.deprel !== "nmod:poss" && r.deprel !== "nmod:desc" && r.deprel !== "compound") ?? nominals.find((r) => r.deprel !== "nmod:poss") ?? nominals[0];
      const owner = tgt && qRows.find((r) => r.head === tgt.id && r.deprel === "nmod:poss");
      if (tgt && owner && lemma(wh) === "who") { const p = await possessed(tgt, owner); if (p) return p; }
      if (tgt && lemma(wh) === "who" && tgt.upos === "NOUN") {
        // "who is the president?": a person asked for by description. The thread answers if it ever tied that description to a name
        // (an apposition, a title, a predicate: "Biden, the president"); otherwise it is a typed gap, and an honest one about time
        if (qRows.some((r) => r.head === tgt.id && (r.deprel === "acl" || (r.deprel === "amod" && featsOf(r.feats).NumType === "Ord") || (r.deprel === "amod" && ["first", "last", "only"].includes(lemma(r)))))) { const w = await worldAnswer(); if (w) return w; }
        const head = lemma(tgt), nom = new Set((cast?.referents ?? []).filter((x) => x.kind === "nominal" && x.head === head).map((x) => x.ref));
        const tie = (cast?.edges ?? []).filter((e) => ["apposition", "predicate", "title"].includes(e.type) && ((nom.has(e.a) && !nom.has(e.b)) || (nom.has(e.b) && !nom.has(e.a)))).map((e) => (nom.has(e.a) ? e.b : e.a)).map((r) => cast.referents.find((x) => x.ref === r)).filter((x) => x && x.kind === "name").sort((a, b) => b.mentions - a.mentions)[0];
        trace.push({ step: "description", head, tied: tie?.ref ?? null });
        if (tie) return done({ type: "identity", handled: true, ref: tie.ref, text: `${tie.forms[0][0]}.`, evidence: [{ order: tie.first, text: S.rowsOf.get(tie.first)?.text }].filter((x) => x.text) });
        // A PERSON ASKED FOR BY DESCRIPTION is a gap with a shape, `unknown_description`; no door is named here. The doors DECLARED to fill that shape are tried in turn (doors.mjs `fills`), each handed what the reader marked: the
        // description (the head and the words hung on it before it: "prime minister"), the places the question itself names (the reader's nmod under the head) and the names the thread already holds. Which country is meant is the
        // giver's to weigh by that evidence, and where there is none it says so and asks; the answer to that question is the next message (`asked.kind === "describe"`). Only where givers are available.
        if (know) {
          const part = (r) => [...qRows.filter((x) => x.head === r.id && ["flat", "compound"].includes(String(x.deprel).split(":")[0])), r].sort((a, b) => a.id - b.id).map((x) => x.form).join(" ");
          const desc = [...qRows.filter((r) => r.head === tgt.id && r.id < tgt.id && ["compound", "amod"].includes(String(r.deprel).split(":")[0]) && ["NOUN", "PROPN", "ADJ"].includes(r.upos)).map((r) => lemma(r)), head].join(" ");
          const places = qRows.filter((r) => r.head === tgt.id && String(r.deprel).split(":")[0] === "nmod" && r.deprel !== "nmod:poss" && ["PROPN", "NOUN"].includes(r.upos)).map(part);
          const context = [...new Set((cast?.referents ?? []).filter((b) => b.kind === "name").flatMap((b) => (b.forms ?? []).map((f) => f[0])).filter(Boolean))];
          const fillers = doors.fillers("unknown_description");
          for (const dn of fillers) {
            const out = lastOut = await callDoor(dn, { description: desc, places, context }); trace.push({ step: "description_gap", door: dn, description: desc, places, ok: out.ok, gap: out.gap ?? null, basis: out.basis ?? null });
            if (!out.ok && out.gap === "no_such_office_there") return done({ type: "identity", handled: false, gap: out.gap, text: out.text, cites: [], detail: { title: "How I read the question", rows: [{ rung: "you asked", where: q, verdict: `a person asked for by description: “${desc}” of ${places.join(" or ")}` }, ...(out.trail ?? [])] } });
            if (!out.ok) continue;
            noteRef(askSig(), { door: dn, name: desc, label: String(out.text ?? "").slice(0, 80), id: out.data?.id ?? out.data?.holder ?? null, claim: null, orders: [], candidates: [] });
            if (out.asks) asked = { kind: "describe", question: q, rows: qRows, description: desc };
            return done({ type: "identity", handled: true, door: dn, text: out.text, cites: out.cites ?? [], ...(out.data ? { data: out.data } : {}),
              detail: { title: "How I read the question", rows: [
                { rung: "you asked", where: q, verdict: `the question word is “${lemma(wh)}”, and what is asked about is the common noun “${head}”${desc !== head ? ` (read with the words the reader hangs on it: “${desc}”)` : ""}, not a name` },
                { rung: "in the thread", where: `nothing you told me ties “${head}” to a name`, verdict: "so it is not known from what you said, and it cannot be answered from the thread" },
                { rung: "the gap", where: "a person, asked for by description", verdict: `the doors declared to fill that shape are tried in turn: ${fillers.map((n) => `/${n} (${doors.get(n)?.about})`).join("; ")}` },
                { rung: "handed over", where: `the description “${desc}”`, verdict: `${places.length ? `the places the question names: ${places.join(", ")}` : "no place named in the question"}; ${context.length} name${context.length === 1 ? "" : "s"} the thread already holds` },
                ...(out.trail ?? [])] } });
          }
        }
        // no door that fills the shape knew: the web is asked (what Wikipedia and Wikidata do not hold, a search engine's news and pages may)
        { const w = webDoor ? await worldAnswer() : null; if (w?.handled) return w; }
        return done({ type: "identity", handled: false, gap: "unknown_description", text: `I haven't been told who the ${head} is. If you mean the current one, that changes over time, and I have no source for it.` });
      }
      if (tgt) {
        const pinfo = tgt.upos === "PRON" ? pronounInfo(featsOf(tgt.feats), order) : null;
        if (pinfo?.open) {   // two people it could be, and nothing in the thread says either one's gender: he asks, and uses the answer
          asked = { kind: "which", question: q, rows: qRows, row: tgt.id, cls: pinfo.cls, options: pinfo.candidates };
          trace.push({ step: "identity", target: tgt.form, open: pinfo.candidates.map((c) => c.label) });
          return done({ type: "identity", handled: false, gap: "pronoun_open", text: `Do you mean ${listOr(pinfo.candidates.map((c) => c.label))}?` });
        }
        if (pinfo?.ref && ["title", "name", "snapshot"].includes(pinfo.via?.source)) {   // the pronoun was settled by a name prior: it is a claim, with its source and how often that source is right
          const nm = S.refByRef.get(pinfo.ref)?.forms?.[0]?.[0] ?? pinfo.ref;
          if (ideation) { const c = idea({ label: `${quote(tgt.form)} stands for ${nm}`, relation: { subject: tgt.form, verb: "stands for", object: nm }, door: "induced", giver: `name prior:${pinfo.via.source}` });
          ideation.assess(c, { verdict: "supported", method: "deduction", by: `the name prior (${pinfo.via.source})`, basis: `${quote(nm)} reads as ${pinfo.cls === "f" ? "a woman's" : "a man's"} name (${pinfo.via.source}; ${pinfo.via.text ?? "reliability not recorded"})`, license: "a prior that records how often each source has been right on held-out text" }); }
          trace.push({ step: "gender", of: nm, source: pinfo.via.source, reliability: pinfo.via.text });
        }
        const ref = pinfo?.ref ?? refOf(tgt), being = ref ? S.refByRef.get(ref) : null, known = !!being && (probe.referents.find((x) => x.ref === ref)?.first ?? order) < order;
        trace.push({ step: "identity", target: tgt.form, bound: tgt.upos === "PRON" ? ref : null, known });
        // A NOUN THE QUESTION QUALIFIES ("the name of my pet", "my locker code", "the amount of row 2") IS FOUND BY THAT STRUCTURE, NOT BY DISCOURSE LINKING. A definite noun's link back to an
        // earlier mention lapses once another sentence comes between, so with one sentence told the question was answered and with two it was not; and a link without the qualifiers can
        // land on row 1 when row 2 was asked. The sentences that count are those holding the same noun with every qualifier the question gave it.
        const narrowed = tgt.upos === "NOUN" ? qualifiers(qRows, tgt) : [];
        const held = narrowed.length ? [...S.rowsOf.entries()].filter(([o, x]) => o < order && (x.rows ?? []).some((n) => n.upos === "NOUN" && lemma(n) === lemma(tgt) && narrowed.every((q2) => qualifiers(x.rows, n).includes(q2)))).map(([o]) => o)
          : known && S.sentencesOfRef.has(ref) ? [...S.sentencesOfRef.get(ref)] : [];
        const heldOrders = held.filter((o) => !withdrawn.has(o));   // a sentence taken back (or pushed back on) is no longer something the thread answers from
        if (narrowed.length && heldOrders.length) {
          const sents = heldOrders.sort((x, y) => x - y).slice(0, 3).map((o) => ({ order: o, text: S.rowsOf.get(o)?.text })).filter((x) => x.text);
          const by = givenAt.get(sents[0].order);
          return done({ type: "identity", handled: true, text: `${by ? `${by} says` : "You told me"} ${sents.map((x) => quote(x.text)).join(" and ")}`, evidence: sents });
        }
        if (heldOrders.length) {
          const p = await engine.wordProfile("", { ref });
          const sents = heldOrders.sort((a, b) => a - b).slice(0, 3).map((o) => ({ order: o, text: S.rowsOf.get(o)?.text })).filter((x) => x.text);
          const name = being.forms[0][0], lead = p?.portrait?.lead; lastTopic = { name }; remember(name, { outside: sents.every((x) => givenAt.has(x.order)) });
          // each sentence under the name of who said it: the user, or the giver that supplied it (Wikidata and Wikipedia are not one voice)
          const groups = []; for (const x of sents) { const who = givenAt.get(x.order) ?? "You told me"; const g = groups.at(-1); if (g && g.who === who) g.texts.push(x.text); else groups.push({ who, texts: [x.text] }); }
          const told = groups.map((g) => `${g.who === "You told me" ? g.who : `${g.who} says`} ${g.texts.map((x) => quote(x)).join(" and ")}`).join(". ");
          const said = `${tgt.upos === "PRON" ? `That would be ${name}.${told ? " " : ""}` : ""}${told || (tgt.upos === "PRON" ? "" : `${name}.`)}`;
          return done({ type: "identity", handled: true, ref, text: said, evidence: sents, profile: { lead, propositions: p?.portrait?.propositions ?? [] } });
        }
        if (tgt.upos === "PRON") return done({ type: "identity", handled: false, gap: "no_antecedent", text: "I don't know who you mean: nothing said so far gives that pronoun someone to point to." });
        if (know && ["PROPN", "NOUN"].includes(tgt.upos) && ownNow().length) { const g = gauge(); trace.push(gaugeStep(g)); if (g.ownFirst) { const o = await worldAnswer(true, false, true); if (o) return o; } }   // where the belief says the conversation draws on the person's own sources, they come before any giver's
        if (know && tgt.upos === "PROPN") {   // a name the thread has not met: a gap of shape unknown_referent, filled by the doors that declare it
          const r = await reference(nameChunk(tgt)); if (r) return r;
        }
        const mine = qRows.find((r) => r.head === tgt.id && r.deprel === "nmod:poss" && r.upos === "PRON" && ["1", "2"].includes(featsOf(r.feats).Person));
        if (mine) return done({ type: "identity", handled: false, gap: "not_told", text: `I haven't been told ${featsOf(mine.feats).Person === "1" ? "your" : "my"} ${tgt.form}.` });
        const yoursDown = (n) => qRows.some((r) => r.head === n.id && r.deprel === "nmod:poss" && (["1", "2"].includes(featsOf(r.feats).Person) || yoursDown(r)));
        if (tgt.upos === "NOUN" && yoursDown(tgt)) return done({ type: "identity", handled: false, gap: "not_told", text: "You haven't told me that." });
        const ground = tgt.upos === "NOUN" ? groundOf(qRows, parse, { given: notYours }) : null;
        if (ground) return done({ type: "identity", handled: false, gap: "in_ground", text: groundGap(ground), evidence: ground.sentences.slice(-3).map((t) => ({ text: t })) });
        // "a prime number", "the tallest mountain on Earth": the words around the noun are part of what is asked, so the noun alone is never looked up
        if (tgt.upos === "NOUN" && qRows.some((r) => r.head === tgt.id && ["amod", "compound", "nmod"].includes(r.deprel))) { const w = await worldAnswer(); if (w) return w; }
        if (know && tgt.upos === "NOUN") {   // what a thing IS: the opening of the article about it, and the dictionary's sense, each named
          const d = await tool("define", { word: lemma(tgt) }, () => know.lookup(lemma(tgt))); trace.push({ step: "definition", giver: d.source?.label ?? "English Wiktionary" });
          const opening = await wikiOpening(giverJson, lemma(tgt), 1, sentenceCut);
          const sense = d.primary ? trimEnd(d.primary, ".: \t\n") : null, entry = sense ? given(d.source?.label ?? "English Wiktionary", { id: `${lemma(tgt)}${d.source?.pos ? ` (${d.source.pos})` : ""}`, url: d.source?.url ?? null, quote: d.primary }) : null;
          if (opening || sense) {
            const told = opening ? condense(parser.rowsOf(opening.sentences[0]) ?? [], { name: opening.title, read: (x) => parser.rowsOf(x) ?? [] }).text : null;
            return done({ type: "definition", handled: true, text: [told, sense ? `${told ? "As a word" : cap(tgt.form)}, English Wiktionary gives${told ? ` “${tgt.form}”` : ""}: ${sense}.` : null].filter(Boolean).join("\n\n"),
              evidence: opening ? [{ order: null, text: opening.sentences[0], given: "Wikipedia" }] : [], cites: [opening?.cite, entry].filter(Boolean) });
          }
        }
        if (know && ["PROPN", "NOUN"].includes(tgt.upos) && ownNow().length && !gauge().ownFirst) { const o = await worldAnswer(true, false, true); if (o) return o; }   // the world was asked first and had nothing: the person's own sources are the last to be asked
        return done({ type: "identity", handled: false, gap: "unknown_referent", text: `I haven't been told about ${tgt.upos === "PROPN" ? nameChunk(tgt) : tgt.form}, and no giver I can reach knows it.` });
      }
    }
    // relational: the engine's answer over the frames
    const qNeg = qRows.some(negMark);   // the question's own polarity mark ("Who did not give ...?", "Who never gave ...?")
    // the question's pronouns are resolved by the SAME probe binding the identity path uses: 'he die' -> 'tolstoy die' for the frame match
    const resolver = (form) => {
      const lf = String(form).toLowerCase();
      const r = qRows.find((x) => x.upos === "PRON" && String(x.form).toLowerCase() === lf);
      const named = r ? topicName(r) : null; if (named) return [named, ...String(named).split(" ")];
      const ref = r ? refOf(r) : null;
      return ref ? (engine.S.refByRef.get(ref)?.forms ?? []).map(([f]) => f) : [];
    };
    engine.setWordResolver(resolver);
    // WHEN OR WHERE someone the speaker has not spoken of was born or died: asked of the giver that holds it as a datum, before any sentence is picked out of a page
    if (know && !qNeg) {
      const rows = outward(), asks = wh ? lemma(wh) : null, verb = rows.find((r) => r.upos === "VERB" && ["death", "birth"].includes(LIFE_EVENT[lemma(r)])), subj = verb && rows.find((r) => r.head === verb.id && String(r.deprel).startsWith("nsubj") && r.upos === "PROPN");
      const who = subj ? rows.filter((r) => r === subj || (r.head === subj.id && ["compound", "flat", "flat:name"].includes(r.deprel))).sort((x, y) => x.id - y.id).map((r) => r.form).join(" ") : "";
      const told = who && parse.some((p) => !givenAt.has(p.order) && p.rows.some((r) => who.toLowerCase().split(" ").includes(String(r.form).toLowerCase())));
      if (who && !told && (asks === "when" || asks === "where")) {
        const w = await callDoor("life", `${LIFE_EVENT[lemma(verb)]} ${asks} of ${who}`);
        trace.push({ step: "life_event", about: who, ok: w.ok, ...(w.ok ? {} : { gap: w.gap }) });
        if (w.ok) { const out = done({ type: "answer", handled: true, text: w.text, cites: w.cites }); last = out; return out; }
      }
    }
    if (chainBound?.bound?.length) trace.push({ step: "who_from_reading_chain", bound: chainBound.bound.map((b) => `${b.word} = ${b.to}`) });
    else if (chainBound?.gap) trace.push({ step: "reading_chain", ok: false, gap: chainBound.gap });
    let a = await tool("recall", { question: q }, () => engine.answer(q, { polarity: true, neg: qNeg, skip: withdrawn }));
    // the thread may hold the question's own participants in a NEGATED clause ("Mina did not give Jonathan a book"): then the answer is "not Mina", with the sentence
    if (!a.answers?.length && !qNeg) {
      const n = await tool("recall", { question: q, polarity: "negated" }, () => engine.answer(q, { polarity: true, neg: true, skip: withdrawn, eye: false }));
      if (n.answers?.length) {
        const who = [...new Set(n.answers[0].answer.map((x) => x.text))];
        const ev = n.answers.slice(0, 2).map((x) => ({ order: x.order ?? null, text: x.sentence }));
        trace.push({ step: "negated", frames: n.answers.length });
        const none = who.length && n.answers[0].answer.every((x) => x.none);   // the one told to fill it is itself the negation ("Nobody", "no book"): it IS the answer
        // what is missing comes first, then what IS said, with its sentence. "No" answers a yes/no question; a who/what question with only a denial is not answered by it
        const said = quote(ev[0].text), asked = wh ? String(wh.form).toLowerCase() : "";
        const text = none ? `${cap(who.join(" or "))}: ${said}` : who.length ? `Nothing here says ${asked || "which"}. It does say it was not ${who.join(" or ")}: ${said}` : `No: ${said}`;
        const out = done({ type: "answer", handled: true, text, evidence: ev });
        last = out; return out;
      }
    }
    // THE PRONOUN MAY MEAN SOMEONE ELSE. "Mina gave Jonathan a book. Sara watched them. Who did she give a book to?": the newest "she" gave nothing. A listener tries the others it could be, among those
    // the speaker named; exactly one of them having done what is asked settles it, and the reply says so; two or more is asked about.
    let reread = null;
    if (!qNeg) {
      const pron = qRows.find((r) => { const F = featsOf(r.feats); return r.upos === "PRON" && F.Person === "3" && F.PronType === "Prs" && ["Masc", "Fem"].includes(F.Gender) && !topicName(r); });
      if (pron) {
        const cls = featsOf(pron.feats).Gender === "Masc" ? "m" : "f", bound = refOf(pron);
        const others = (cast?.referents ?? []).filter((b) => b.kind === "name" && b.ref !== bound && (classOfBeing(b) ?? cls) === cls && parse.some((p) => !givenAt.has(p.order) && p.rows.some((x) => cast.mentionOf?.[`${p.order}.${x.id}`] === b.ref)));
        const fit = [];
        for (const b of others.slice(0, 6)) {
          engine.setWordResolver((form) => (String(form).toLowerCase() === String(pron.form).toLowerCase() ? b.forms.map(([f]) => f) : []));
          const x = await engine.answer(q, { polarity: true, neg: qNeg, skip: withdrawn });
          if (x.answers?.length) fit.push({ b, x });
        }
        engine.setWordResolver(resolver);
        const answered = !!a.answers?.length, mine = bound ? cast.referents.find((b) => b.ref === bound) : null;
        // two people the pronoun could be have each done what is asked: ask which, whichever the recency reading picked
        const rivals = answered ? (mine && fit.length ? [mine, ...fit.map((f) => f.b)] : []) : fit.length > 1 ? fit.map((f) => f.b) : [];
        if (rivals.length > 1) { const names = rivals.map((b) => b.forms[0][0]); asked = { kind: "which", question: q, rows: qRows, row: pron.id, cls, options: rivals.map((b) => ({ ref: b.ref, label: b.forms[0][0] })) }; trace.push({ step: "which", pronoun: pron.form, between: names }); return done({ type: "relational", handled: false, gap: "pronoun_open", text: `Do you mean ${listOr(names)}?` }); }
        if (!answered && fit.length === 1) { a = fit[0].x; reread = { pron: pron.form, name: fit[0].b.forms[0][0] }; trace.push({ step: "reread", pronoun: pron.form, as: reread.name, tried: others.length }); }
      }
    }
    // the exact verb found nothing: before the world, the notes under a near verb (see standInFor)
    let verbNote = null;
    if (!a.answers?.length && !qNeg && a.read?.kriya && !a.read.copular && a.gaps?.some((g) => g.gap === "action_not_in_text" || g.gap === "the_text_does_not_say")) {
      const sv = await standInFor(q, a.read.kriya, qNeg); trace.push(sv.step);
      if (sv.g?.verdict === "same") { a = sv.heard.get(sv.g.chosen.verb); verbNote = { asked: sv.step.asked, read: sv.g.chosen.verb, similarity: sv.g.chosen.similarity, also: sv.g.alsoSays ?? [] }; }
      else if (sv.g?.verdict === "other") {
        const said = sv.g.answers.map((x) => `“${x.verb}”: ${x.answer.join(" and ")}`).join("; ");
        return done({ type: "relational", handled: false, gap: "near_verbs_differ", text: `What I hold says different things under verbs close to “${sv.step.asked}” (${said}), so I won't pick one for you.`, evidence: sv.g.answers.flatMap((x) => (sv.heard.get(x.verb)?.answers ?? []).slice(0, 1).map((y) => ({ order: parse.find((p) => p.text === y.sentence)?.order ?? null, text: y.sentence }))) });
      }
    }
    // what the question is about, by part of speech (no word list): the content words, without the question word, the auxiliaries and the function words
    // It is read off the question as it leaves the thread (a bound pronoun is its name), and a question word is the gap, never a search word.
    const topicRows = outward().filter((r) => !["PRON", "AUX", "PUNCT", "DET", "ADP", "SCONJ", "CCONJ", "PART"].includes(r.upos) && featsOf(r.feats).PronType !== "Int" && !WH_ANY.has(lemma(r)));
    const topic = topicRows.map((r) => r.form).join(" ") || null;
    const saysSomething = qRows.some((r) => !["PRON", "AUX", "PUNCT", "DET", "ADP", "SCONJ", "CCONJ", "PART"].includes(r.upos));   // a question word counts here: "where is she?" asks something, so an unbound "she" is asked about
    // READABLE before anything leaves: the user's words go to an outside service only if the reader knows them (a name, a number, or a word its part-of-speech prior holds). A message in
    // another language or a spelling the reader has never seen is not a question about the world the chat can research: it stays here (and it is a privacy line, not only a quality one).
    const known = (r) => [r.form, r.lemma].filter(Boolean).some((w) => !!classifyWord(String(w).toLowerCase(), { posPrior: pr.posPrior })?.found);
    const unreadable = topicRows.filter((r) => r.upos !== "PROPN" && r.upos !== "NUM" && !known(r));
    const looked = []; let lookedOk = false;
    // "Can you share some basic knowledge on Git?": the "you" of a request is who is asked, not what is asked about (and "tell me" names who gets it), so neither makes the question about us. DECLARED, English: the modals that open such a request.
    const asksOf = (r) => (r.deprel === "nsubj" && qRows.some((x) => x.head === r.head && x.deprel === "aux" && ["can", "could", "would", "will"].includes(String(x.lemma ?? x.form).toLowerCase()))) || r.deprel === "iobj";
    const aboutUs = qRows.some((r) => ((r.upos === "PRON" && ["1", "2"].includes(featsOf(r.feats).Person)) || isYou(r)) && !asksOf(r));   // “u” is “you” (isYou, the same test the persona path uses): "great! u r starting on sunday right?" is about the user and me, never a search   // a question about you or me is about this chat, not about the world
    // every name the question uses is a referent the thread already holds: the thread has been asked about its own people, and the world cannot say what was said in it
    // A pronoun the thread binds to one of its own people counts as their name here; the topic a giver told about is the exception, it is looked up by name.
    const names = qRows.filter((r) => (r.upos === "PROPN" && r.deprel !== "vocative") || (r.upos === "PRON" && featsOf(r.feats).Person === "3" && featsOf(r.feats).PronType === "Prs" && refOf(r) && !topicName(r)));
    const allKnown = names.length > 0 && names.every((r) => { const ref = refOf(r); return ref && (probe.referents.find((x) => x.ref === ref)?.first ?? order) < order; });
    // a pronoun nothing in the notebook gives someone to point to ("is it worth doing?", "could that be the problem"): a man asks what it stands for; he does not look the rest up
    const dangling = qRows.filter((r) => r.upos === "PRON" && (featsOf(r.feats).Person === "3" || featsOf(r.feats).PronType === "Dem") && !topicName(r) && !(refOf(r) && (probe.referents.find((x) => x.ref === refOf(r))?.first ?? order) < order));
    if (!a.answers?.length && saysSomething && !aboutUs && dangling.length) { trace.push({ step: "no_research", why: `“${dangling[0].form}” has nothing in the thread to point to` }); asked = { kind: "antecedent", question: q, rows: qRows, row: dangling[0].id }; return done({ type: "relational", handled: false, gap: "no_antecedent", text: `I don't know what ${quote(dangling[0].form)} stands for: nothing said so far gives it anything to point to. Who or what do you mean?` }); }
    if (!a.answers?.length && topic && !aboutUs && allKnown) trace.push({ step: "no_research", why: "every name in the question is someone the thread already holds" });
    // one rare word ("penicillin") is let through when the question's own verb is a word the reader knows; two unknown words, or one with no verb to go by ("what is the captial of italy"), stay here
    const foreign = unreadable.length > 1 || (unreadable.length === 1 && !topicRows.some((r) => r.upos === "VERB" && known(r)));
    if (!a.answers?.length && topic && !aboutUs && !allKnown && foreign) trace.push({ step: "no_research", why: `words the reader does not know: ${unreadable.map((r) => r.form).join(", ")}`, unreadable: unreadable.length });
    // a yes/no question that names nobody and nothing by name ("is the course worth doing?") is not something an encyclopedia settles: a sentence found by its words would "confirm" what it never said
    const namesNothing = !wh && !outward().some((r) => r.upos === "PROPN");
    const aboutKind = qRows.some((r) => String(r.deprel).startsWith("nsubj") && r.upos === "NOUN" && (qRows.some((d) => d.head === r.id && d.upos === "DET" && ["a", "an"].includes(lemma(d))) || (featsOf(r.feats).Number === "Plur" && !qRows.some((d) => d.head === r.id && ["det", "nmod:poss"].includes(d.deprel)))));
    if (!a.answers?.length && topic && !aboutUs && !allKnown && !foreign && namesNothing && aboutKind) { const w = await worldAnswer(); if (w) return w; }
    if (!a.answers?.length && topic && !aboutUs && !allKnown && !foreign && namesNothing) trace.push({ step: "no_research", why: "a yes/no question with no name in it" });
    if (!a.answers?.length && topic && !aboutUs && !allKnown && !foreign && !namesNothing) {   // NOT KNOWING: the doors that declare this gap's shape go and read, and the question is asked again
      // WHEN OR WHERE someone was born or died is a datum Wikidata holds under a declared property: ask for it before reading pages for it
      const asks = wh ? lemma(wh) : null, event = LIFE_EVENT[a.read?.kriya], someone = outward().filter((r) => r.upos === "PROPN").map((r) => r.form).join(" ");
      const kinSubject = outward().some((r) => r.upos === "NOUN" && String(r.deprel).startsWith("nsubj") && outward().some((x) => x.head === r.id && x.deprel === "nmod:poss"));
      if (event && !kinSubject && (event === "writing" ? asks === "what" : asks === "when" || asks === "where") && someone) {
        const w = await callDoor("life", `${event} ${asks} of ${someone}`);
        if (w.ok) { const out = done({ type: "answer", handled: true, text: w.text, cites: w.cites }); last = out; return out; }
        trace.push({ step: "life_event", gap: w.gap });
      }
      const sourced = await worldAnswer(); if (sourced) return sourced;
      // no model steered a lookup, and the question demands a source dated from today on: the doors left (hunt, search) read Wikipedia whole and show no date, so none is asked
      if (route.demand) { const g = noLive(false); trace.push({ step: "no_research", why: "a time asked of an event not yet over: no door gives a source dated from today on" }); return done({ type: "relational", handled: false, gap: g.gap, text: g.text, cites: [] }); }
      const fill = doors.fillers("no_answer"); trace.push({ step: "research", gap: "no_answer", doors: fill, topic });
      for (const dn of fill) {
        if (dn === "hunt") {   // the hunt answers, or says exactly why it could not; only a question it cannot hunt at all falls through to the plain search
          const w = await callDoor("hunt", topic);
          if (w.ok) {
            if (ideation) { const c = idea({ label: `${trimEnd(q, "?")}: ${w.text.slice(0, -1)}`, relation: { subject: "the answer", verb: "is", object: w.text.slice(0, -1) }, door: "given", giver: "wikipedia" }); ideation.assess(c, { verdict: "supported", method: "deduction", by: "the void hunt (sentences read from Wikipedia)", basis: `a sentence on ${w.cites[0]?.id ?? "Wikipedia"} says it`, license: "a named giver's own text: it licenses the claim, it is not witnessed in the thread" }); }
            // an answer to "who" that is a name brings that person into the conversation: "Who wrote War and Peace?" then "When did he die?"
            if (qRows.some((r) => ["who", "whom"].includes(lemma(r)))) { const named = (parser.rowsOf(w.text) ?? []).filter((r) => r.upos !== "PUNCT"); if (named.length && named.every((r) => r.upos === "PROPN")) remember(named.map((r) => r.form).join(" ")); }
            const out = done({ type: "answer", handled: true, text: w.text, evidence: w.evidence ?? [], cites: w.cites });
            last = out; return out;
          }
          if (["several_fill_the_void", "relation_not_attested", "nothing_fills_the_void", "source_rate_limited"].includes(w.gap)) return done({ type: "relational", handled: false, gap: w.gap, text: w.text, cites: w.cites ?? [], research: { gap: "no_answer", args: topic } });
          looked.push(w.text); continue;
        }
        const w = await callDoor(dn, topic); if (w.ok) { lookedOk = true; looked.push(w.text.slice(0, -1)); a = await tool("recall", { question: q, after: dn }, () => engine.answer(q, { polarity: true, neg: qNeg, skip: withdrawn })); break; } looked.push(w.text); }
    }
    trace.push({ step: "relational", read: a.read ?? null, answers: a.answers?.length ?? 0 });
    // WHAT WAS REPORTED WAS TOLD: "the clerk emailed that it is set for May 12" answers "when" with the date, said as a report. Never "you haven't told me" (found 2026-12-07).
    const report = !a.answers?.length ? [...(a.hedged ?? [])].reverse().find((x) => x.how === "reported" && x.filler && !!x.neg === !!qNeg) : null;
    if (report) return done({ type: "answer", handled: true, text: `${report.filler[0].toUpperCase()}${report.filler.slice(1)}, as reported. You told me: ${quote(report.sentence)}`, cites: [{ label: "what you told me" }], evidence: [{ order: report.order, text: report.sentence }] });
    if (!a.answers?.length && a.hedged?.length) { const h = a.hedged.slice(-2); return done({ type: "relational", handled: false, gap: "not_asserted", text: `You haven't told me that it happened. What you told me is ${h.map((x) => quote(x.sentence)).join(" and ")}`, evidence: h.map((x) => ({ order: x.order, text: x.sentence })) }); }
    if (a.answers?.length) {
      const top = a.answers[0];
      if (top.confirms) {   // a yes/no question: the thread holds the very event asked about
        const ev = a.answers.slice(0, 2).map((x) => ({ order: x.order ?? null, text: x.sentence }));
        const by = givenAt.get(ev[0].order ?? parse.find((p) => p.text === ev[0].text)?.order);   // a sentence a giver supplied is the giver's, never "you told me"
        const out = done({ type: "answer", handled: true, text: `Yes: ${by ? `${by} says` : "you told me"} ${quote(ev[0].text)}`, evidence: ev.map((e) => (by ? { ...e, given: by } : e)) });
        last = out; return out;
      }
      // an answer that is a pronoun is not "She.": the referent it stands for, or an honest "I can't tell which"
      const sayFiller = (x) => {
        if (!x.pron || !x.node) return x.text;
        const dot = x.node.indexOf("."), o = Number(x.node.slice(1, dot < 0 ? undefined : dot)), row = dot < 0 ? null : S.rowsOf.get(o)?.rows?.find((r) => r.id === Number(x.node.slice(dot + 2)));
        const pt = row ? participantOf(o, row) : null; if (pt?.chat) { trace.push({ step: "participant", said: x.text, as: personForm(row, pt.kind) }); return personForm(row, pt.kind); }   // "I" the user told is "you" to the user; "you" the user told is "I"
        const info = row ? pronounInfo(featsOf(row.feats), o, row) : null;
        if (info?.ref) {
          const nm = S.refByRef.get(info.ref)?.forms?.[0]?.[0] ?? x.text;
          if (["title", "name", "snapshot", "told"].includes(info.via?.source)) {   // settled by the name prior: said, with its source and how often that source is right
            if (ideation) { const c = idea({ label: `${quote(x.text)} stands for ${nm}`, relation: { subject: x.text, verb: "stands for", object: nm }, door: "induced", giver: `name prior:${info.via.source}` });
            ideation.assess(c, { verdict: "supported", method: "deduction", by: `the name prior (${info.via.source})`, basis: `${quote(nm)} reads as ${info.cls === "f" ? "a woman's" : "a man's"} name (${info.via.source}; ${info.via.text ?? "reliability not recorded"})`, license: "a prior that records how often each source has been right on held-out text" }); }
            trace.push({ step: "gender", of: nm, source: info.via.source, reliability: info.via.text });
          }
          lastBinding = { cls: info.cls, ref: info.ref, label: nm, pron: x.text };
          return nm;
        }
        return info?.open ? `${quote(x.text)}, but I can't tell whether that is ${listOr(info.candidates.map((c) => c.label))}` : x.text;
      };
      const fillers = top.answer.filter((x, i, all) => !all.some((y, j) => j !== i && y.label === x.label && y.text.length > x.text.length && y.text.includes(x.text)));   // "rum and treasure" and its own part "and treasure" are one answer
      const phraseOf = fillers.map(sayFiller).join(" and ");
      const ev = a.answers.slice(0, 3).map((x) => { const pp = parse.find((y) => y.text === x.sentence); return { order: pp?.order ?? null, text: x.sentence, ...(pp && givenAt.has(pp.order) ? { given: givenAt.get(pp.order) } : {}) }; });
      const out = done({ type: "answer", handled: true, text: `${cap(phraseOf)}.${reread ? ` I read “${reread.pron}” as ${reread.name}: of those it could mean, only ${reread.name} fits what you asked.` : ""}${verbNote ? ` I read “${verbNote.asked}” as “${verbNote.read}”, which is what I hold.${(verbNote.also ?? []).map((x) => ` I also hold “${x.verb}”: ${x.answer.join(" and ")}.`).join("")}` : ""}`, evidence: ev, answers: a.answers.slice(0, 3).map((x) => x.answer) });
      last = out; return out;
    }
    const gap = a.gaps?.[0];
    return done({ type: "relational", handled: false, gap: gap?.gap ?? "no_answer", text: aboutUs && !a.answers?.length ? (qRows.some((r) => ["PRON", "DET"].includes(r.upos) && featsOf(r.feats).Person === "1") ? "You haven't told me that." : "I only know what's been said in this chat.") : foreign && !a.answers?.length ? "I couldn't read some of those words, so I didn't look anything up." : looked.length ? (lookedOk ? `I haven't been told that, and I went to look: ${looked.at(-1)}, but it doesn't answer it.` : `I haven't been told that, and I couldn't look it up: ${looked.at(-1)}`) : "I haven't been told that.", detail: gap?.detail ?? null, ...(topic ? { research: { gap: "no_answer", args: topic } } : {}) });
  }

  /** turn(message) → the reply to ONE message, whatever it is: small talk, a calculation, a question, or a statement to read into the fold */
  /** a message is READ before it is routed: claims about what it is, each resting on marks, judged by one rule (acts.mjs), put forward as candidates so janus's spiral projects their
   *  standing and a later message can withdraw them. The routing below follows the standing act; nothing is decided in passing. */
  // WHAT AN ELLIPSIS MEANS. A message that opens "and …" or "what/how about …" and carries only a name, a pronoun or an operator leaves the rest to the last question: it is said back in full, and the reply
  // says how it was read. Anything else is not rewritten.
  // what a corrected statement replaces: an earlier statement of the speaker's with the same action and a shared participant but a different doer ("Mina gave Jonathan a book" after "No, Lucy gave Jonathan the book")
  const replacedBy = (added) => {
    for (const o of added) {
      const now = parse.find((p) => p.order === o), verb = now?.rows.find((r) => r.head === 0 && r.upos === "VERB"); if (!verb) continue;
      const part = (p, v, rel) => p.rows.filter((r) => r.head === v.id && rel.some((x) => String(r.deprel).startsWith(x))).map((r) => String(r.lemma ?? r.form).toLowerCase());
      for (const p of parse) {
        if (p.order >= o || givenAt.has(p.order) || withdrawn.has(p.order)) continue;
        const v = p.rows.find((r) => r.head === 0 && r.upos === "VERB" && String(r.lemma).toLowerCase() === String(verb.lemma).toLowerCase()); if (!v) continue;
        const shared = part(p, v, ["obj", "iobj", "obl"]).some((w) => part(now, verb, ["obj", "iobj", "obl"]).includes(w)), other = part(p, v, ["nsubj"])[0] !== part(now, verb, ["nsubj"])[0];
        if (shared && other) { withdrawn.add(p.order); return p.text; }
      }
    }
    return null;
  };
  const RETURNS = [["going", "back", "to"], ["back", "to"], ["returning", "to"], ["anyway", "about"], ["regarding"]];
  const OPENERS = [["and", "what", "about"], ["and", "how", "about"], ["what", "about"], ["how", "about"], ["and"]];
  const inFull = (t) => {
    const lastAsked = where.lastAsked(); if (!lastAsked) return null;
    const rows = (parser.rowsOf(t) ?? []).filter((r) => r.upos !== "PUNCT"), low = rows.map((r) => String(r.form).toLowerCase());
    const open = OPENERS.find((o) => o.every((w, i) => low[i] === w)); if (!open) return null;
    const rest = rows.slice(open.length); if (!rest.length || rest.length > 4) return null;
    if (lastAsked.value !== undefined && OPS.has(String(rest[0].form).toLowerCase()) && rest.length >= 2) return `What is ${lastAsked.value} ${rest.map((r) => r.form).join(" ")}?`;
    const names = rest.every((r) => r.upos === "PROPN" || ["compound", "flat", "flat:name"].includes(r.deprel)), pron = rest.length === 1 && rest[0].upos === "PRON" && featsOf(rest[0].feats).Person === "3";
    if (!names && !pron) return null;
    const before = (parser.rowsOf(lastAsked.text) ?? []);
    let from = before.findIndex((r) => r.upos === "PROPN" && r.deprel !== "vocative"), to = from;
    if (from >= 0) while (before[to + 1]?.upos === "PROPN") to++;
    else { from = to = before.findIndex((r) => r.upos === "PRON" && featsOf(r.feats).Person === "3" && featsOf(r.feats).PronType === "Prs"); }
    if (from < 0) return null;
    const NOM = { him: "he", her: "she", them: "they" }, said = rest.map((r) => (pron ? NOM[String(r.form).toLowerCase()] ?? r.form : r.form)).join(" ");
    return detok([...before.slice(0, from).map((r) => r.form), said, ...before.slice(to + 1).map((r) => r.form)]);
  };
  // A CORRECTION THAT ONLY ADDS WORDS TO THE LAST QUESTION, WHEN THAT QUESTION IS STILL OPEN ("when is larry ellison testifying?" ... "no, in front of congress, I mean"). What the chat believes the conversation is about
  // (the projection: the turn just before is a question it could not answer, with its gap) is an input of the route (route.mjs reads the marks): the fragment is the question again, said back in full with the words added.
  const refinedFull = (rows) => {
    const last = where.turns().at(-1), asked = where.lastAsked(), r = asked ? refinementOf(rows, { last }) : null; if (!r) return null;
    const said = detok(r.add.map((x) => x.form));
    return { of: asked.text, gap: r.gap, turn: last.n ?? null, said, full: `${trimEnd(asked.text, "?.! ")} ${said}?` };
  };
  // ---- A PUSH-BACK ON THE CHAT'S OWN LAST ANSWER (a giver's word it passed on) is a VERDICT against the door that gave it (outcomes.mjs). The answer is withdrawn with its claim and the sentences it brought into the thread,
  // it is not given again in this thread, and the person is asked which of the giver's other candidates was meant (or told there is none); the verdict is written to the log. What the person said besides ("the musician") is
  // held against the candidates' descriptions: one that holds it alone is the answer.
  const trimPunct = (w) => { let a = 0, z = w.length; const P = ".,;:!?()\"“”‘’"; while (a < z && P.includes(w[a])) a++; while (z > a && P.includes(w[z - 1])) z--; return w.slice(a, z); };
  const lineOf = (c) => { const d = trimEnd(String(c.description ?? "no description"), "."); return d.toLowerCase().startsWith(String(c.label ?? "").toLowerCase()) ? `${d}.` : `${c.label}: ${d}.`; };
  const pickReferent = (cands, ws) => { const sc = cands.map((c) => ({ c, n: ws.filter((w) => `${c.label ?? ""} ${c.description ?? ""}`.toLowerCase().split(" ").map(trimPunct).includes(w)).length })), top = Math.max(0, ...sc.map((x) => x.n)), best = sc.filter((x) => x.n === top); return top > 0 && best.length === 1 ? best[0].c : null; };
  const contentOf = (rs) => rs.filter((r) => ["NOUN", "PROPN", "ADJ", "VERB"].includes(r.upos)).map((r) => String(r.lemma ?? r.form).toLowerCase());
  const takeChosen = async (c, name, candidates) => { const line = lineOf(c), n0 = parse.length; await say(line, { given: "Wikidata" }); lastTopic = { name: c.label }; noteRef("which|chosen", { door: "person", name, label: c.label, id: c.id ?? null, claim: null, orders: Array.from({ length: parse.length - n0 }, (_, i) => n0 + i), candidates }); return line; };
  const disputeRef = async (t, by, rows, ids = []) => {
    const ref = lastRef; judgeRef(ref, OUT.verdictOf(true)); lastRef = null; if (ref.id) rejected.add(String(ref.id)); if (ref.label) rejected.add(String(ref.label));
    // THE OTHER ONE: pushed back on an answer that came from one standpoint (your own sources, or the world), the same question is asked of the OTHER, and the choice is appended to the log for this name. Where the other has
    // nothing the ordinary push-back goes on as before. The two answers are never joined: the first is set aside, the second is given with its own source.
    if (ref.question && ref.register && (ref.register === "world" ? ownNow().length > 0 : true)) {
      const other = ref.register === "own" ? "world" : "own";
      try {
        const again = await turn(ref.question, { register: other, refines: ref.turn, by: "pushback", _inner: true });
        if (again?.handled) return { ...again, question: t, type: again.type ?? "answer", handled: true, text: `Okay, not ${ref.label ?? "that one"}. ${again.text}`, trace: [{ step: "disputed", of: ref.label ?? null, by, rejected: ref.id ?? null, alternatives: [] }, ...(again.trace ?? [])] };
      } catch { /* the ordinary push-back goes on */ }
    }
    if (ref.claim) ideation?.withdraw(ref.claim, "the person pushed back on it"); for (const o of ref.orders ?? []) withdrawn.add(o);
    const nameWords = String(ref.name ?? "").toLowerCase().split(" ").filter(Boolean), hint = contentOf(rows).filter((w) => !nameWords.includes(w));
    const alts = (ref.candidates ?? []).filter((c) => c.id !== ref.id && c.label && sameWords(String(c.label).toLowerCase().split(" ").filter(Boolean), nameWords)).slice(0, 5), chosen = alts.length ? pickReferent(alts, hint) : null;
    const steps = [{ step: "disputed", of: ref.label, by, withdrew: ref.claim ?? null, sentences: (ref.orders ?? []).length, rejected: ref.id ?? null, alternatives: alts.map((c) => `${c.id} ${c.label}`) }];
    let text, extra = {};
    if (chosen) { const line = await takeChosen(chosen, ref.name, alts); steps.push({ step: "chosen", of: ref.name, label: chosen.label, by: "what you said is in its description and in no other's" }); text = `Okay, not ${ref.label}. ${line}`; extra = { type: "reference", from: "Wikidata" }; }
    else if (alts.length) { asked = { kind: "referent", name: ref.name, candidates: alts }; text = `Okay, not ${ref.label}. Others the giver lists under “${ref.name}”: ${alts.map((c) => `${c.label} (${c.description ?? "no description"})`).join("; ")}. Which did you mean?`; }
    else text = `Okay, I've set that aside${ref.label ? ` (“${ref.label}”)` : ""} and I won't give it again. Tell me more about who you mean.`;
    return { question: t, tools: [], cites: [], ...extra, type: extra.type ?? "correction", handled: true, text, trace: steps, thought: ideation ? ideation.view([...new Set([...ids, ref.claim].filter(Boolean))]) : null, acts: { working: "correction", open: false } };
  };
  /** a push-back reaches a giver's answer only when it is the message right after it */
  const answerJustGiven = () => !!lastRef && !lastRef.judged && lastRef.turn === ledger.length;

  async function turn(message, opts = {}) {
    const t = String(message ?? "").trim(); if (!t) return null;
    if (opts.register && opts.refines == null) { const was = [...ledger].reverse().find((e) => e.message === t); if (was) opts = { ...opts, refines: was.n }; }   // asked again the way the person chose: the answer it replaces
    // TAKING BACK ("That's wrong.", "No, forget that."): what goes is the last thing the speaker TOLD, even when questions came in between
    if (!t.startsWith("/")) {
      const words = (parser.rowsOf(t) ?? []).filter((r) => r.upos !== "PUNCT"), rest = words.filter((r, i) => !(i === 0 && (r.upos === "INTJ" || String(r.form).toLowerCase() === "no"))), low = rest.map((r) => String(r.lemma ?? r.form).toLowerCase());
      const wrong = rest.length >= 2 && rest.length <= 4 && ["that", "this", "it"].includes(low[0]) && ["wrong", "false", "incorrect", "untrue"].includes(low.at(-1)) && !low.includes("not");
      const forget = rest.length >= 2 && rest.length <= 3 && ["forget", "scratch", "ignore"].includes(low[0]) && ["that", "this", "it"].includes(low[1]);
      if (wrong || forget) {
        if (answerJustGiven()) return disputeRef(t, wrong ? "you said it was wrong" : "you told me to forget it", words);   // “that” is the answer just given, not what you told me before it
        await refold();
        const last = [...parse].reverse().find((p) => !givenAt.has(p.order) && !withdrawn.has(p.order));
        if (last) { withdrawn.add(last.order); return { question: t, type: "correction", handled: true, text: `Okay, I've set aside what you told me: ${quote(last.text)}`, tools: [], trace: [{ step: "taken_back", order: last.order }], cites: [{ label: "what you told me", quote: last.text }], acts: { working: "correction", open: false } }; }
        return { question: t, type: "correction", handled: false, gap: "nothing_to_take_back", text: "You haven't told me anything I could set aside.", tools: [], trace: [{ step: "taken_back" }], acts: { working: "correction", open: false } };
      }
    }
    // GOING BACK TO A SUBJECT ("Back to Tolstoy. When was he born?"): the opening names who is being talked about again; it is not a fact to be stored
    if (!opts._returned && !t.startsWith("/")) {
      const pieces = splitSentences(t, { abbreviations: abbr(t) }), head = (parser.rowsOf(pieces[0]?.text ?? "") ?? []).filter((r) => r.upos !== "PUNCT"), low = head.map((r) => String(r.form).toLowerCase());
      const lead = RETURNS.find((o) => o.every((w, i) => low[i] === w));
      if (lead && head.length > lead.length && head.slice(lead.length).every((r) => r.upos === "PROPN" || ["compound", "flat", "flat:name", "det"].includes(r.deprel))) {
        const name = head.slice(lead.length).filter((r) => r.upos === "PROPN").map((r) => r.form).join(" ");
        if (name) {
          await refold(); const known = where.salient().find((g) => g.name.toLowerCase().split(" ").includes(name.toLowerCase()))?.name ?? name;
          remember(known, { part: "returned" }); lastTopic = { name: known };
          const rest = pieces.length > 1 ? t.slice(pieces[1].offset).trim() : "";
          if (!rest) return { question: t, type: "recall", handled: true, text: `Back to ${known}.`, tools: [], trace: [{ step: "return", to: known }], cites: [] };
          const r = await turn(rest, { ...opts, _returned: true }); return r ? { ...r, question: t, trace: [{ step: "return", to: known }, ...(r.trace ?? [])] } : r;
        }
      }
    }
    // A QUESTION ABOUT THE CONVERSATION, or about what was told in it (memory.mjs): answered by quoting the record
    if (!t.startsWith("/")) {
      await refold();
      const held = (o) => !givenAt.has(o) && !withdrawn.has(o), rowsNow = parser.rowsOf(t) ?? [];
      const refers = (order, row, name) => { const F = featsOf(row.feats), info = row.upos === "PRON" ? pronounInfo(F, order, row) : null, ref = info?.ref ?? cast?.mentionOf?.[`${order}.${row.id}`]; return !!ref && (cast?.referents ?? []).find((b) => b.ref === ref)?.forms?.some(([f]) => String(f).toLowerCase() === String(name).toLowerCase()); };
      const mentions = (order, name) => !!parse.find((p) => p.order === order)?.rows.some((r) => String(r.form).toLowerCase() === String(name).toLowerCase() || (r.upos === "PRON" && refers(order, r, name)));
      const m = memory.answer(rowsNow, { parse, held, mentions, refers });
      if (m) { const told = (m.evidence ?? []).filter((e) => e.text).map((e) => ({ label: "what you told me", quote: e.text })); return { question: t, ...m, cites: m.cites ?? told, tools: [], trace: [{ step: "memory", from: "the record of this conversation" }], acts: { working: "recall", open: false, alternatives: [] } }; }
    }
    if (!opts._full && !t.startsWith("/")) {
      const full = inFull(t);
      if (full) { const r = await turn(full, { ...opts, _full: true }); return r ? { ...r, question: t, taken: `I read this as “${full}”`, trace: [{ step: "ellipsis", read_as: full }, ...(r.trace ?? [])] } : r; }
    }
    // WHICH LANGUAGE IS IT, before it is read (mechanic 5, nexus rule 8: the reader never defaults to English). This chat reads English: its thread is declared English (`thread: "eng"`), and the gate is asked what the
    // MESSAGE is. A message it positively places elsewhere (a language no codec reads, or one it names that is not English) or whose script no prior holds is a typed gap and nothing is read into the thread. A message it
    // cannot place by its words (a laugh, "hmm", one unknown word: the detector did not decide) is read as the thread's declared English, and the trace says it was undecided; refusing "Who smiled?" because the
    // identifier is unsure would be the chat failing at its own language. A slash is a door called by hand; an inner turn is not asked again.
    if (!opts._gated && !t.startsWith("/") && READING.readerFor) {
      let g = null; try { g = await READING.readerFor(t, { thread: "eng", known: [...new Set((cast?.referents ?? []).filter((b) => b.kind === "name").map((b) => b.forms?.[0]?.[0]).filter(Boolean))] }); } catch { g = null; }   // the gate itself unavailable: the old reading stands, and state() says so
      const name = (stem) => { try { return stem ? new Intl.DisplayNames(["en"], { type: "language" }).of(stem) : null; } catch { return null; } };
      const placedElsewhere = g && !g.gap && g.language && g.language !== "eng", noCodec = g?.gap?.gap === "no_codec", notVendored = g?.gap?.gap === "codec_not_vendored", foreignScript = g?.gap?.gap === "no_language" && g.gap.evidence === "script";
      // THE DETECTOR DID NOT DECIDE, AND THERE IS A LOT TO READ: the gate's own counts (gap.readable words, gap.knownToEnglish of them known to the English prior) cannot tell novel English NAMES from foreign words ("Zelko met Brannoc."
      // is 3 readable, 1 known, like "kal milte hai yaar" 4 and 1), but the message can: a word typed with a capital in the middle of a sentence is a name's kind of word, not evidence of another language. So a message is refused as
      // "not English I know" only when it has three or more words that English does not know, typed in lower case (or opening a sentence), and they are most of what it says; one or two unknowns and names are read as the thread's
      // English. Romanised Hindi has no codec and no script marker; this is how it is told from English with names, and it is a count, not a language ID (the gate's). It applies only where the priors home HAS a language
      // identifier: the 20-file stand-in has none and almost no inflected English, so there "Casey smiled. They waved." would look mostly unknown.
      const unknownWords = g?.gap?.gap === "no_language" && g.gap.evidence === "detector" && await identifierWorks() ? (() => {
        const toks = parser.rowsOf(t) ?? []; let n = 0;
        const letters = (w) => [...w].filter((ch) => ch.toLowerCase() !== ch.toUpperCase()).length, hasDigit = (w) => [...w].some((ch) => ch >= "0" && ch <= "9"), stops = new Set([".", "!", "?"]);   // a character with two cases is a letter of a cased script (a foreign script was refused above)
        for (let i = 0; i < toks.length; i++) { const w = String(toks[i].form); if (toks[i].upos === "PUNCT" || letters(w) < 2 || hasDigit(w)) continue; const opening = i === 0 || stops.has(String(toks[i - 1].form)); const capital = w[0] !== w[0].toLowerCase(); if (capital && !opening) continue; if (!wordKnown(toks[i])) n++; }
        return n; })() : 0;
      // THE SAME WORDS ASKED OF THE OTHER LANGUAGES' PRIORS (language-place.mjs; the owner's Spanish loop, 2026-11-24): "quien eres?" is two words English has not met, which no count of three catches, and it was read as English.
      // For a message the detector did not decide, a prior that holds every readable word and wins the identifier's duel against English by the gate's own floor places it. That is a possibility, not the identifier's answer, so nothing
      // is read on it (a typed gap beats a guess): the reply names the language, or the languages when several hold the words. Only where the priors home has an identifier.
      const byPriors = langPlace && g?.gap?.gap === "no_language" && g.gap.evidence === "detector" && await identifierWorks()
        ? langPlace.placeByPriors(langPlace.readableWords(parser.rowsOf(t) ?? []), t, { declared: "eng", declaredKnows: (w) => wordKnown({ form: w }) }) : null;
      if (byPriors) {
        const text = byPriors.language ? `That looks like ${name(byPriors.language) ?? byPriors.language}, but from its words alone, so I haven't read it.` : `I can't tell which language that is: it could be ${listOr(byPriors.candidates.map((s) => name(s) ?? s))}. It isn't English I know, so I haven't read it.`;
        return { question: t, type: "unread", handled: false, gap: "language_open", text, tools: [], trace: [{ step: "language", language: byPriors.language, candidates: byPriors.candidates, evidence: "priors", gap: "language_open", detail: byPriors.detail }], acts: { working: "unread", open: false, alternatives: [] } };
      }
      // ANOTHER LANGUAGE WITH A UD PARSER IS ANSWERED IN ITS OWN FOLD (2026-11-29, thread-lang.mjs): the thread keeps one fold per language, built from the same pieces, and a message the gate places in such a language is read into
      // it (a statement) or answered from it (a question: a message that ends in a question mark). Its answers are copied spans of what was said in that language. A language with no parser stays the typed gap below.
      if (placedElsewhere) {
        const lt = await (langThreads.get(g.language) ?? langThreads.set(g.language, makeLangThread({ lang: g.language, hl, onRead: keptAs(g.language) })).get(g.language));
        if (!lt.gap) {
          const step = { step: "language", language: g.language, evidence: g.evidence ?? null, gap: null, detail: `answered in its own ${g.language} fold (${lt.state().parseBy ?? "UD parser"}); ${lt.state().gaps.join("; ")}` };
          if (t.endsWith("?") || t.endsWith("？") || t.endsWith("؟")) { const r = await lt.ask(t); return { ...r, question: t, tools: [], trace: [step], acts: { working: r.type, open: false, alternatives: [] } }; }
          const r = await lt.say(t); return { question: t, type: "read", handled: true, language: g.language, text: r?.sentences ? "Noted." : "Noted, though I found nothing in it to hold.", facts: [], referents: [], sentences: r?.sentences ?? 0, tools: [], trace: [step], acts: { working: "read", open: false, alternatives: [] } };
        }
      }
      const mostlyUnknown = unknownWords >= 3 && unknownWords * 2 > (g?.gap?.readable ?? 0);
      if (placedElsewhere || noCodec || notVendored || foreignScript || mostlyUnknown) {
        const lang = name(g.language ?? g.gap?.language);
        const text = mostlyUnknown ? "I couldn't tell what language that is: most of the words aren't English I know, so I haven't read it." : foreignScript ? "That is in a script I have no reader for, so I haven't read it." : notVendored ? `That looks like ${lang ?? "a language I have no name for"}. A reader for it is catalogued (${g.gap.licence ?? "licence not redistributable"}) but not installed on this machine, so I haven't read it. ${g.gap.detail ?? ""}`.trim() : noCodec ? `That looks like ${lang ?? "a language I have no name for"}, and I have no reader for it yet, so I haven't read it.` : `That looks like ${lang ?? "another language"}. I read English here, so I haven't read it.`;
        return { question: t, type: "unread", handled: false, gap: notVendored ? "codec_not_vendored" : noCodec ? "no_codec" : foreignScript || mostlyUnknown ? "no_language" : "language_not_english", text, tools: [], trace: [{ step: "language", language: g.language ?? g.gap?.language ?? null, evidence: g.evidence ?? g.gap?.evidence ?? null, gap: g.gap?.gap ?? "not_english", detail: g.gap?.detail ?? null }], acts: { working: "unread", open: false, alternatives: [] } };
      }
      if (g?.gap) opts = { ...opts, _langTrace: { step: "language", language: null, evidence: g.gap.evidence ?? null, gap: g.gap.gap, detail: `${g.gap.detail ?? ""}${g.gap.candidate ? " (candidate: " + JSON.stringify(g.gap.candidate) + ")" : ""}`.trim(), read_as: "english (the thread's declared language)" } };
      opts = { ...opts, _gated: true };
    }
    const rows = parser.rowsOf(t) ?? [], ws = rows.filter((r) => r.upos !== "PUNCT").map((r) => String(r.lemma ?? r.form).toLowerCase());
    const n = ++msgN, witness = `${id}:m${n}#0-${Math.max(1, t.length)}`, root = rows.find((r) => r.head === 0 && r.upos !== "PUNCT");
    const cut = splitSentences(t, { abbreviations: abbr(t) });
    // the facts only the English reader can give the acts (acts.mjs reads universal marks and is handed these as booleans)
    const puzzle = !!puzzleOf(t), small = ws.length <= 3 ? SMALL.find(([words]) => words.some((w) => ws.includes(w))) : null, slash = t.startsWith("/");
    const request = !slash && isRequest(rows, root) && rows.filter((r) => r.head === 0 && r.upos !== "PUNCT").length === 1 && cut.length === 1;
    const composite = cut.length > 1 && cut.at(-1).text.trim().endsWith("?") && !cut.slice(0, -1).some((c) => c.text.trim().endsWith("?"));
    // a leading name and comma before a question or a request is who is spoken to (mechanic 10): a deixis, not a referent
    let address = null;
    { const lead = rows[0]?.upos === "INTJ" ? 1 : 0, nm = rows[lead], cm = rows[lead + 1];
      if (nm?.upos === "PROPN" && cm?.form === "," && !rows.some((r) => r.deprel === "conj" && r.head === nm.id)) {
        const rest = t.slice(t.indexOf(",") + 1).trim(), rr = parser.rowsOf(rest) ?? [], rw = rr.filter((r) => r.upos !== "PUNCT").map((r) => String(r.lemma ?? r.form).toLowerCase());
        if (rest && (rest.endsWith("?") || WH_ANY.has(rw[0]) || isRequest(rr, rr.find((r) => r.head === 0 && r.upos !== "PUNCT")))) address = { name: nm.form, rest };
      } }
    const marks = marksOf(rows, { wh: WH_ANY.has(ws[0]), small: !!small, calc: !!compute(t) || !!calculate(rows), puzzle, slash, composite, request, address: !!address });
    markLog.push({ text: t, marks: Object.keys(marks).filter((k) => marks[k]), aboutChat: rows.some((r) => String(r.deprel ?? "").startsWith("nsubj") && featsOf(r.feats).Person === "2"), words: rows.filter((r) => r.upos !== "PUNCT").map((r) => [r.form, r.upos]) });   // the ledger's view: the act marks, whether its subject is "you", and each word with its class
    const propose = (label, relation, basisOk, assess) => { if (!ideation) return null; const cid = ideation.propose({ label, relation, door: "presented", witnesses: [witness] }); ideation.assess(cid, assess); return cid; };
    const by = "the reader's marks and the act rule", words = (ks) => ks.map((k) => MARK_TEXT.eng[k] ?? k).join(", ");
    const ids = [...(opts._ids ?? [])];

    // ---- an address is a claim of its own, then the rest of the message is read as itself
    if (address) {
      ids.push(propose(`this message is addressed to ${address.name}`, { subject: "this message", verb: "is addressed to", object: address.name }, true, { verdict: "supported", method: "testimony", by, basis: `a name and a comma at the start, before ${address.rest.endsWith("?") ? "a question" : "a request"}`, witnesses: [witness] }));
      const out = await turn(address.rest, { ...opts, _ids: ids });
      return out ? { ...out, addressed: address.name, trace: [{ step: "addressed", to: address.name }, ...(out.trace ?? [])] } : out;
    }

    // ---- A CORRECTION OF A BINDING (the owner, 2026-11-24: "if the person says 'that's not right' they can correct the record and the system will be right next time"). "No, I meant Jordan", "that's not
    // right, she is Jordan", "no, they means Casey", "Natasha is a man": what the user says outranks the chat's pick (a table's lean is noted when it disagrees, never obeyed over the user). The being named must
    // be one the thread holds. The earlier pick is taken off the record as the delta ("not Casey"), later answers follow, and the correction is written to the log so the next thread starts from it. The rest
    // of the message ("He smiled.") is read as itself.
    {
      const fixes = [], rest = [];
      for (const c of cut) {
        const f = bindingOf(parser.rowsOf(c.text) ?? []), being = f ? beingNamed(f.name) : null;
        if (f && being && (f.kind !== "meant" || lastBinding)) fixes.push({ ...f, being, text: c.text }); else rest.push(c.text);
      }
      if (fixes.length) {
        const said = [], steps = [];
        for (const f of fixes) {
          const b = f.being, label = b.forms[0][0], cls = f.kind === "meant" ? lastBinding.cls : f.cls, pron = f.kind === "meant" ? String(lastBinding.pron ?? "").toLowerCase() : f.pron;
          const prev = f.kind !== "class" && lastBinding && lastBinding.ref !== b.ref && lastBinding.cls === cls ? lastBinding : null;
          if (prev && told.get(prev.ref) === cls) told.delete(prev.ref);
          const lean = cls === "m" || cls === "f" ? genderOf(label.split(" ")) : null, against = lean && lean !== cls ? lean : null;
          told.set(b.ref, cls); if (f.kind !== "class") lastBinding = { cls, ref: b.ref, label, pron };
          const head = f.kind === "class" ? `Right: ${label} is ${f.said}.` : cls === "x" ? `Right: “${pron || "they"}” means ${label}.` : `Right: ${pron || (cls === "f" ? "she" : "he")} is ${label}${prev ? `, not ${prev.label}` : ""}.`;
          said.push(against ? `${head} (${label} is usually ${against === "m" ? "a man's" : "a woman's"} name; I'll go with what you said.)` : head);
          steps.push({ step: "rebound", kind: f.kind, name: label, cls, was: prev?.label ?? null, source: "you said so", ...(against ? { prior_leaned: against } : {}) });
          ids.push(propose(f.kind === "class" ? `${label} is ${f.said}` : `${quote(pron || "they")} is ${label}`, { subject: f.kind === "class" ? label : pron || "they", verb: "is", object: f.kind === "class" ? f.said : label }, true, { verdict: "supported", method: "testimony", by: "your correction", basis: `you said so${prev ? `, and it takes my earlier pick (${prev.label}) back` : ""}; what you say outranks what I picked or what a table leans`, witnesses: [witness] }));
          try { if (log) weaveEntry(log, { cell: "REC·Figure", kind: "correction", addr: `${id}:c${msgN}:${Date.now()}`, body: { key: label.toLowerCase(), class: cls, said: f.text, thread: id, was: prev?.label ?? null } }); } catch { /* the log is not there: the correction still holds in this thread */ }
        }
        const inner = rest.length ? await turn(rest.join(" "), { ...opts, _ids: ids }) : null;
        return { question: t, ...(inner ?? { tools: [] }), type: "correction", handled: true, text: [...said, inner?.text].filter(Boolean).join(" "), trace: [...steps, ...(inner?.trace ?? [])], thought: ideation ? ideation.view([...new Set(ids)]) : null, acts: { working: "correction", open: false } };
      }
    }

    // ---- a push-back right after a giver's answer: the reader's opening-“no” mark, or a statement (not a question, not a command) whose subject is “you”
    if (answerJustGiven() && !asked) {
      const statement = !marks.final_question_mark && !marks.imperative_form && !marks.aux_first && !marks.wh_word && !t.startsWith("/");
      const aboutChat = rows.some((r) => String(r.deprel ?? "").startsWith("nsubj") && featsOf(r.feats).Person === "2");
      if (marks.correction_mark || (aboutChat && statement)) return disputeRef(t, marks.correction_mark ? "an opening “no”" : "a statement about “you”", rows, ids);
    }

    // ---- a correction takes the previous reading back, and whatever rests on it
    // a bare "no" straight after the chat asked "did you mean that as a question?" is the answer to THAT, not a correction of what was said before; "no, Pierre hates Natasha." has a clause of its own and is a correction
    if (marks.correction_mark && !((asked?.kind === "act" || asked?.kind === "code") && !rows.some((r) => r.upos === "VERB" || r.upos === "AUX"))) {
      const cid = propose("this message corrects your previous one", { subject: "this message", verb: "corrects", object: "your previous message" }, true, lastAct
        ? { verdict: "supported", method: "testimony", by, basis: `an opening “no”, and there is a previous message to correct`, witnesses: [witness] }
        : { verdict: "refuted", method: "deduction", by, basis: "an opening “no”, but nothing was said before it to correct" });
      if (cid && lastAct) {
        ids.push(cid, lastAct.claim, ...lastAct.dependents);
        ideation?.withdraw(lastAct.claim, "the next message corrects it");
        for (const o of lastAct.orders) withdrawn.add(o);
        const comma = t.indexOf(","), rest = comma >= 0 ? t.slice(comma + 1).trim() : "", gone = lastAct; lastAct = null;
        const before = parse.length, inner = rest && (parser.rowsOf(rest) ?? []).some((r) => r.upos === "VERB" || r.upos === "AUX") ? await turn(rest, { ...opts, _ids: ids }) : null;
        const fix = inner ? null : refinedFull(rows), refined = fix ? await turn(fix.full, { ...opts, _full: true }) : null;   // the open question, asked again with the words added
        const replaced = replacedBy(Array.from({ length: parse.length - before }, (_, i) => before + i));
        const text = replaced ? `Noted. That replaces what you told me before: ${quote(replaced)}` : inner ? `Okay, I've set that aside. ${inner.text}` : refined ? `Taking that as part of your question, “${fix.full}”: ${refined.text}` : "Okay, I've set that aside. What did you mean?";
        return { question: t, ...(inner ?? refined ?? { type: "correction", handled: true, tools: [], trace: [] }), type: "correction", handled: refined ? refined.handled !== false : true, text, trace: [{ step: "correction", withdrew: gone.claim }, ...(refined ? [{ step: "ellipsis", read_as: fix.full }, { step: "refined", of: fix.of, added: fix.said, gap: fix.gap, turn: fix.turn, why: refined.text }] : []), ...((inner ?? refined)?.trace ?? [])], thought: ideation ? ideation.view([...new Set(ids)]) : null, acts: { working: "correction", open: false } };
      }
      if (cid) ids.push(cid);
    }

    // ---- the claims about what this message is
    const j = judge(candidates(marks));
    if (opts.forceAct) { j.working = opts.forceAct; j.open = false; j.alternatives = []; }   // the user said what they meant: the act is no longer open
    let workingClaim = null;
    if (ideation) {
      for (const c of j.claims) {
        const label = LABEL.eng[c.act];
        const claim = propose(`this message counts as ${label}`, { subject: "this message", verb: "counts as", object: label }, true,
          c.standing === "holds" ? { verdict: "supported", method: "testimony", by, basis: `supported by ${words(c.for)}`, witnesses: [witness] }
          : c.standing === "refuted" ? { verdict: "refuted", method: "deduction", by, basis: `supported by ${words(c.for)}, but ${words(c.against)} count${c.against.length > 1 ? "" : "s"} against it` }
          : { verdict: "unresolved", method: "deduction", by, basis: `supported by ${words(c.for)}, but ${j.alternatives.concat(j.working).filter((a) => a !== c.act).map((a) => LABEL.eng[a]).join(" or ")} fits as well` });
        ids.push(claim); if (c.act === j.working) workingClaim = claim;
      }
      if (j.working === "unread") { workingClaim = propose("this message counts as something I couldn't read", { subject: "this message", verb: "counts as", object: LABEL.eng.unread }, true, { verdict: "unresolved", method: "deduction", by, basis: "no mark supports any kind of message" }); ids.push(workingClaim); }
    }
    if (asked && asked.kind !== "act" && asked.kind !== "code" && j.working !== "fragment") asked = null;
    const premise = ideation && !j.open && j.working !== "unread" ? workingClaim : null;   // a claim that is only open cannot be a premise of an answer
    const aOpts = { ...opts, actIds: ids, actPremise: premise };
    const finish = (out, orders = []) => {
      if (!out) return out;
      // what a later "no" corrects is the last message that SAID something (a statement, a question, a sum), never a social remark or one that could not be read: "really?" does not take "Pierre loves Natasha" back
      if (workingClaim && !["social", "unread", "fragment"].includes(j.working)) lastAct = { claim: workingClaim, orders, dependents: out.ideaIds?.filter((x) => !ids.includes(x)) ?? [] };
      return { question: t, ...out, ...(opts._langTrace ? { trace: [opts._langTrace, ...(out.trace ?? [])] } : {}), acts: { working: j.working, open: j.open, alternatives: j.alternatives }, taken: j.open ? null : takenAs(j), thought: ideation ? ideation.view([...new Set([...ids, ...(out.ideaIds ?? [])])]) : (out.thought ?? null) };
    };

    // ---- MECHANIC 7: a question the chat put to the user is answered by the next fragment, IF the fragment fits what was asked. A man who asked "what does it stand for?" and is told
    // "the course" says "is the course worth doing?" back to himself; told "Natasha" for "is it open?", or "Hahaha", or "!pt", he asks again. The fit is read from the reader's own
    // marks: the gap is a pronoun with a gender and number, the answer must be a noun phrase of the right kind (a name for he or she, whose lean the given-name table must not contradict;
    // a noun the reader knows, or a thing the thread already holds, for it); anything else is not an answer. The rebuilt question then goes through the same guards as any question.
    if (asked?.kind === "referent") {   // "which did you mean?" answered by words that hold in one candidate's description and no other's
      if (j.working !== "fragment") asked = null;
      else { const pend = asked, ws = contentOf(rows), c = pickReferent(pend.candidates, ws);
        if (c) { asked = null; const line = await takeChosen(c, pend.name, pend.candidates); return { question: t, type: "reference", handled: true, text: line, from: "Wikidata", tools: [], cites: [], trace: [{ step: "chosen", of: pend.name, label: c.label, by: "your words hold in its description and in no other's" }], acts: { working: "answer", open: false, alternatives: [] } }; }
        return { question: t, type: "clarify", handled: false, gap: "referent_open", text: `None of them has ${ws.length ? ws.map((w) => `“${w}”`).join(" or ") : "that"} alone in its description. Which did you mean: ${pend.candidates.map((x) => `${x.label} (${x.description ?? "no description"})`).join("; ")}?`, tools: [], cites: [], trace: [{ step: "chosen", of: pend.name, none: ws }], acts: { working: "fragment", open: true, alternatives: [] } }; }
    }
    if (asked && j.working === "fragment" && asked.kind === "describe") {   // "which country?" answered by a place: the question is asked again with it ("who is the president of France?")
      const pending = asked; asked = null;
      let end = rows.length; while (end > 0 && rows[end - 1].upos === "PUNCT") end--;
      let e2 = pending.rows.length; while (e2 > 0 && pending.rows[e2 - 1].upos === "PUNCT") e2--;
      const fill = detok(rows.slice(0, end).map((r) => r.form)), rebuilt = `${detok(pending.rows.slice(0, e2).map((r) => r.form))} of ${fill}?`;
      const inner = await turn(rebuilt, { ...opts });
      return inner ? { ...inner, paired: { question: pending.question, answer: fill, rebuilt }, trace: [{ step: "paired", asked: pending.question, answer: fill, rebuilt }, ...(inner.trace ?? [])] } : inner;
    }
    if (asked && j.working === "fragment" && asked.kind === "which") {
      const pending = asked, pron = pending.rows.find((r) => r.id === pending.row);
      let end = rows.length; while (end > 0 && rows[end - 1].upos === "PUNCT") end--;
      const fill = detok(rows.slice(0, end).map((r) => r.form)), pick = pending.options.find((c) => c.label.toLowerCase() === fill.toLowerCase() || c.label.toLowerCase().split(" ").includes(fill.toLowerCase()));
      const cid = propose(`this message settles who ${quote(pron.form)} is`, { subject: "this message", verb: "answers", object: "the question about the pronoun" }, true, pick
        ? { verdict: "supported", method: "testimony", by, basis: `${quote(fill)} is one of the two I asked about, and you said it`, witnesses: [witness] }
        : { verdict: "refuted", method: "deduction", by, basis: `${quote(fill)} is neither of the two I asked about` });
      if (!pick) return finish({ type: "identity", handled: false, gap: "answer_does_not_fit", text: `I can't use ${quote(fill || t)}: I asked whether you mean ${listOr(pending.options.map((c) => c.label))}.`, question: t, tools: [], trace: [{ step: "pairing_refused", why: "not one of the options" }], ideaIds: [cid].filter(Boolean) });   // the question stays open
      asked = null; told.set(pick.ref, pending.cls); lastBinding = { cls: pending.cls, ref: pick.ref, label: pick.label, pron: pron.form };   // what the user settled is evidence from here on: this being is "she", so "he" is someone else
      const rebuilt = detok(pending.rows.map((r) => (r.id === pending.row ? pick.label : r.form)));
      const inner = await turn(rebuilt, { ...opts, _ids: [...ids, cid].filter(Boolean) });
      return inner ? { ...inner, paired: { question: pending.question, answer: pick.label, rebuilt }, trace: [{ step: "paired", asked: pending.question, answer: pick.label, rebuilt }, ...(inner.trace ?? [])] } : inner;
    }
    if (asked && j.working === "fragment" && asked.kind === "antecedent") {
      const pending = asked, pron = pending.rows.find((r) => r.id === pending.row), pf = featsOf(pron.feats);
      let end = rows.length; while (end > 0 && rows[end - 1].upos === "PUNCT") end--;   // the answer, without the punctuation it ended with (from the reader's rows)
      const body = rows.slice(0, end), fill = detok(body.map((r) => r.form));
      const heads = body.filter((r) => r.upos === "NOUN" || r.upos === "PROPN"), names = body.filter((r) => r.upos === "PROPN");
      const shapeOk = body.length > 0 && heads.length > 0 && body.every((r) => ["DET", "ADJ", "NOUN", "PROPN", "NUM", "ADP", "PART"].includes(r.upos));
      const held = names.length > 0 && names.every((r) => (cast?.referents ?? []).some((b) => (b.forms ?? []).some(([f]) => String(f).toLowerCase() === String(r.form).toLowerCase())));
      const gendered = pf.Gender === "Masc" || pf.Gender === "Fem", lean = names.length ? genderOf(names.map((r) => r.form)) : null;
      const why = !shapeOk ? "it is not a name or a thing" : gendered ? (!names.length ? `“${pron.form}” is a person and “${fill}” is not a name` : lean && lean !== (pf.Gender === "Masc" ? "m" : "f") ? `“${fill}” is usually ${lean === "m" ? "a man's" : "a woman's"} name, and “${pron.form}” is ${pf.Gender === "Masc" ? "a man" : "a woman"}` : null)
        : names.length ? (held ? null : `I don't know “${fill}”, so I can't tell whether it is the thing you mean`) : (heads.every((r) => wordKnown(r)) ? null : `I can't read “${fill}”`);
      const cid = propose(`this message answers your question about ${quote(pron.form)}`, { subject: "this message", verb: "answers", object: "the question about the pronoun" }, true, why
        ? { verdict: "refuted", method: "deduction", by, basis: `it came straight after my question about “${pron.form}”, but ${why}` }
        : { verdict: "supported", method: "testimony", by, basis: `a ${names.length ? "name" : "noun phrase"} that fits “${pron.form}”, straight after I asked what it stood for${gendered && names.length ? (nameGenderGap ? " (I have no table of given names, so I could not check that the name suits “" + pron.form + "”)" : (() => { const e = genderWhy(names.map((r) => r.form)); return e?.gender ? ` (${quote(names[0]?.form ?? e.word ?? fill)} reads as ${e.gender === "f" ? "a woman's" : "a man's"} name: ${e.source}, ${e.reliability?.text ?? "reliability not recorded"})` : " (nothing in the name says whether it is a man's or a woman's)"; })()) : ""}`, witnesses: [witness] });
      if (why) return finish({ type: "relational", handled: false, gap: "answer_does_not_fit", text: `I can't use ${quote(fill || t)} for ${quote(pron.form)}: ${why}. Who or what do you mean?`, question: t, tools: [], trace: [{ step: "pairing_refused", why }], ideaIds: [cid].filter(Boolean) });   // the question stays open
      asked = null;
      const rebuilt = detok(pending.rows.map((r) => (r.id === pending.row ? fill : r.form)));
      const inner = await turn(rebuilt, { ...opts, _ids: [...ids, cid].filter(Boolean) });
      return inner ? { ...inner, paired: { question: pending.question, answer: fill, rebuilt }, trace: [{ step: "paired", asked: pending.question, answer: fill, rebuilt }, ...(inner.trace ?? [])] } : inner;
    }

    // ---- THE CODE OFFER is answered by the next message: a yes (an interjection without negative polarity, the reader's own marks) calls the code door with the sentence that was asked; a no drops it; anything else drops it
    // and is read as itself. Nothing ran before the yes.
    if (asked?.kind === "code") {
      const pending = asked; asked = null;
      const first = rows.find((r) => r.upos !== "PUNCT"), isInterj = first?.upos === "INTJ" && !rows.some((r) => r.upos === "VERB" || r.upos === "AUX"), negative = isInterj && String(first.feats ?? "").split("|").includes("Polarity=Neg");
      if (isInterj && negative) return finish({ type: "social", handled: true, text: "Okay.", question: t, tools: [], trace: [{ step: "code_offer_declined" }] });
      if (isInterj) { const inner = await turn(`/code ${pending.sentence}`, { ...opts, _ids: ids }); return inner ? { ...inner, trace: [{ step: "code_offer_accepted", sentence: pending.sentence }, ...(inner.trace ?? [])] } : inner; }
    }

    // ---- AN OPEN ACT IS ASKED ABOUT, NOT ROUTED TO THE LEAST HARMFUL READING (a man who cannot tell whether "really?" is a question asks "did you mean that as a question?").
    // The answer is the next message: an interjection without negative polarity is yes, one with it is no (the reader's own marks), anything else drops the question.
    if (asked?.kind === "act" && !opts.forceAct) {
      const pending = asked; asked = null;
      const first = rows.find((r) => r.upos !== "PUNCT"), isInterj = first?.upos === "INTJ" && !rows.some((r) => r.upos === "VERB" || r.upos === "AUX"), negative = isInterj && String(first.feats ?? "").split("|").includes("Polarity=Neg");
      if (isInterj) {
        const cid = propose(`this message settles what you meant by ${quote(pending.message)}`, { subject: "this message", verb: "answers", object: "the question about what you meant" }, true, { verdict: "supported", method: "testimony", by, basis: `${negative ? "a no" : "a yes"}, straight after I asked whether ${quote(pending.message)} was ${LABEL.eng[pending.act]}`, witnesses: [witness] });
        if (negative) return finish({ type: "social", handled: true, text: "Okay.", question: t, tools: [], trace: [{ step: "act_settled", act: "not " + pending.act }], ideaIds: [cid].filter(Boolean) });
        const inner = await turn(pending.message, { ...opts, forceAct: pending.act, _ids: [...ids, cid].filter(Boolean) });
        return inner ? { ...inner, settled: { message: pending.message, act: pending.act }, trace: [{ step: "act_settled", act: pending.act }, ...(inner.trace ?? [])] } : inner;
      }
    }
    if (j.open && !opts.forceAct) {
      const act = ["question", "request", "statement"].find((a) => j.alternatives.includes(a)) ?? j.alternatives[0];
      asked = { kind: "act", message: t, act };
      return finish({ type: "clarify", handled: false, gap: "act_open", text: `Did you mean ${quote(t)} as ${LABEL.eng[act]}?`, question: t, tools: [], trace: [{ step: "ask_back", between: [j.working, ...j.alternatives] }] });
    }

    // ---- route by the standing act
    switch (j.working) {
      case "door": return finish(await ask(t, aOpts));
      case "puzzle": return finish(await ask(t, { ...aOpts, door: "reason" }));
      case "calculation": case "question": {
        let out = await ask(t, aOpts);
        // left open, and about a name: say where the ingested corpus speaks of it and of what was asked, as passages, never as the answer
        if (corpus && out.handled === false && ["no_answer", "the_text_does_not_say", "action_not_in_text", "relation_not_attested", "nothing_fills_the_void", "several_fill_the_void", "unknown_referent", "giver_unreachable"].includes(out.gap)) {
          const rows = parser.rowsOf(t) ?? [], words = rows.filter((r) => ["VERB", "NOUN", "ADJ"].includes(r.upos)).map((r) => String(r.lemma ?? r.form).toLowerCase());
          // the corpus is asked only about the names the thread does NOT hold, each as the reader's chunk (corpus.mjs outsideNames)
          const heldName = (n) => (cast?.referents ?? []).some((b) => (b.forms ?? []).some(([f]) => String(f) === n) && (!parse.every((p) => givenAt.has(p.order)) || parse.some((p) => givenAt.get(p.order) === "your file" && p.rows.some((r) => n.split(" ").includes(r.form)))));
          const name = outsideNames(rows, heldName).join(" ");
          const r = name ? await corpus.recall(name, { words, limit: 2 }).catch(() => null) : null, hits = (r?.ok ? r.passages : []).filter((x) => x.shared.length);
          if (hits.length) out = { ...out, text: `${out.text}\n\nThe ingested corpus has these passages that name ${name} and ${hits[0].shared.length > 1 ? "the words you asked about" : `“${hits[0].shared[0]}”`}. They are quoted, not an answer:\n\n${hits.map((x) => `${x.title}: “${x.text}”`).join("\n\n")}`, evidence: [...(out.evidence ?? []), ...hits.map((x) => ({ order: null, text: x.text, given: `the corpus, ${x.title}` }))], cites: [...(out.cites ?? []), ...hits.map((x) => given(`the corpus, ${x.title}`, { id: x.address, quote: x.text }))] };
        }
        return finish(out); }
      case "request": return finish(await ask(t, { ...aOpts, request: true }));
      case "composite": {   // statements and then a question in one message: the statements are read into the fold, then the last sentence is answered
        const head = t.slice(0, cut.at(-1).offset).trim(), before = parse.length, read = await say(head), out = await ask(cut.at(-1).text, aOpts);
        return finish({ ...out, introduced: [{ text: head, source: null, read }, ...(out.introduced ?? [])] }, Array.from({ length: parse.length - before }, (_, i) => before + i));
      }
      case "statement": {
        const before = parse.length, out = await say(t), added = Array.from({ length: parse.length - before }, (_, i) => before + i);
        // "No, Lucy gave Jonathan the book.": a statement opened by a denial replaces the earlier one with the same action and a shared participant but a different doer
        const opens = rows[0] && ["no", "actually", "correction"].includes(String(rows[0].form).toLowerCase());
        const replaced = opens ? replacedBy(added) : null;
        if (replaced) return finish({ ...out, text: `Noted. That replaces what you told me before: ${quote(replaced)}`, ideaIds: [] }, added);
        return finish({ ...out, ideaIds: [] }, added);
      }
      case "social": {   // positive evidence only: an opening interjection, or a known greeting or thanks
        if (small) return finish(last = { type: "smalltalk", handled: true, text: typeof small[1] === "function" ? small[1]() : small[1], question: t, tools: [], trace: [{ step: "smalltalk" }] });
        return finish(last = { type: "social", handled: true, text: "Okay.", question: t, tools: [], trace: [{ step: "social", read: "an opening interjection and nothing else: an acknowledgement, not a fact" }] });
      }
      case "fragment": {   // a bare word or phrase with no predicate and nothing that marks it as a remark: a man does not guess, and does not phone the library with it
        const content = rows.filter((r) => !["PUNCT", "INTJ"].includes(r.upos));
        const heldName = content.length && content.every((r) => r.upos === "PROPN") && (cast?.referents ?? []).some((b) => (b.forms ?? []).some(([f]) => String(f).toLowerCase() === content.map((r) => r.form).join(" ").toLowerCase()));
        if (heldName) return finish(await ask(`Who is ${content.map((r) => r.form).join(" ")}?`, aOpts));   // someone the notebook already holds: say what it says
        return finish({ type: "fragment", handled: false, gap: "fragment_unclear", text: `I'm not sure what you mean by ${quote(t)}.`, question: t, tools: [], trace: [{ step: "fragment", read: "no predicate, and nothing marks it as a remark, a name I hold or a question" }] });
      }
      default: if ((t.endsWith(".") || t.endsWith("!")) && rows.some((r) => r.upos === "VERB")) { const before = parse.length, out = await say(t); return finish({ ...out, ideaIds: [], trace: [{ step: "kept", why: "the reader could not take this sentence apart; it is kept as said and can be quoted back" }] }, Array.from({ length: parse.length - before }, (_, i) => before + i)); }
        return finish({ type: "unread", handled: false, gap: "act_unread", text: "I couldn't tell what kind of message that was.", tools: [], trace: [{ step: "unread" }] });
    }
  }

  /** every third-person gendered pronoun the thread has read, with who the chat takes it to be: a READ-ONLY view (it changes nothing), for comparing the chat's own binding with the canonical read's (eval/chat-register/shadow-read.mjs).
   *  at = the pronoun's character offset in the thread's text, as the canonical read's `at[0]` is; chat = the name it binds to, or null when it is open or has nobody. */
  const bindings = () => parse.flatMap((p) => p.rows.filter((r) => { const F = featsOf(r.feats); return r.upos === "PRON" && F.Person === "3" && F.PronType === "Prs" && (F.Gender === "Masc" || F.Gender === "Fem"); }).map((r) => {
    const info = pronounInfo(featsOf(r.feats), p.order, r), nm = info?.ref ? engine.S.refByRef.get(info.ref)?.forms?.[0]?.[0] ?? null : null;
    return { order: p.order, form: r.form, at: (engine.S.sentenceStart.get(p.order) ?? 0) + (r.start ?? 0), chat: info?.ref && !info.open ? nm : null, open: !!info?.open, candidates: (info?.candidates ?? []).map((c) => c.label), via: info?.via?.source ?? null };
  }));
  /** I AND YOU, in what the USER TYPED: a person in a conversation knows that "I" in the other's message is the other and "you" is themselves. chat = "user" for a first person, "me" for a second person (the chat, whoever it is speaking as);
   *  null inside a quotation (whose words those are is not the user's to say: the canonical read binds them to the quoted speaker, the chat does not read quotations) and in a passage a giver supplied (not the user's words at all).
   *  Singular first person only (we, us, our are the user and others: not one participant). participantOf is the one test; participants() lists every such word of the thread and is a READ-ONLY view like bindings() (at = the character
   *  offset in the thread's text), for comparing with the canonical read's speakerBindings; sayFiller (an answer that is "I" or "you") uses the same test to say it to the user as the user would hear it. */
  const participantOf = (order, r, qs = null) => {
    if (!parse.some((p) => p.order === order) || givenAt.has(order)) return null;
    const F = featsOf(r.feats), kind = (r.upos === "PRON" || r.upos === "DET") && F.Person === "1" && F.Number !== "Plur" ? "speaker" : youRow(r) ? "addressee" : null; if (!kind) return null;
    const at = (engine.S.sentenceStart.get(order) ?? 0) + (r.start ?? 0), quoted = (qs ?? quotesOf(engine.S.text ?? "")).some((q) => at > q.open && at < q.close);
    return { order, form: r.form, at, kind, chat: quoted ? null : kind === "speaker" ? "user" : "me", via: quoted ? "inside a quotation: not the user's words" : "a message the user typed" };
  };
  const participants = () => { const qs = quotesOf(engine.S.text ?? ""); return parse.flatMap((p) => p.rows.map((r) => participantOf(p.order, r, qs)).filter(Boolean)); };
  /** the form of a told "I" (kind "speaker") or "you" (kind "addressee"), said to the user: "you" for the first, "I" for the second, in the place the word held in its clause */
  const personForm = (row, kind) => { const F = featsOf(row.feats), T = PARTICIPANT_FORMS[kind === "speaker" ? "you" : "me"], det = String(row.deprel).startsWith("nmod:poss") || row.deprel === "det:poss";
    return F.Reflex === "Yes" ? T.refl : det ? T.det : F.Poss === "Yes" ? T.ind : String(row.deprel).startsWith("nsubj") ? T.nom : T.acc; };
  // THE CANONICAL COMPARISON (opt-in: CHAT_COMPARE=1 or makeThread({ compare: true }); OFF by default). After a turn that read statements, the thread's text is read by the canonical door (reading.js readDocument) beside
  // the chat's own reading, and the gendered pronouns are paired and counted (compare-read.mjs). It runs AFTER the reply, one at a time (a run waiting to start reads the latest text, so a burst is one run), and never
  // changes or delays what the chat says; a failure is counted, never thrown. Each run is one `read_comparison` entry in the chat's log: counts and the pairs that disagree, never the text. The canonical read is the REAL
  // pipeline, so it runs through the pharos gate and writes what a canonical read writes.
  const cmp = { on: !!compare, runs: 0, errors: 0, last: null, lastError: null }; let cmpChain = Promise.resolve(), cmpPending = false;
  const runCompare = async () => {
    const text = engine.S.text; if (!text || !text.trim()) return;
    const t0 = Date.now(), chat = bindings();
    const w = await (compareRead ?? ((t) => READING.readDocument(t, { language: "eng", rows: true, minCharacters: 1 })))(text);
    const r = compareBindings(chat, w, { text }), sp = compareSpeakers(participants(), w, { text }); cmp.runs++; cmp.last = { at: new Date().toISOString(), ms: Date.now() - t0, sentences: parse.length, pronouns: r.pronouns, counts: r.counts, speakers: { mentions: sp.mentions, counts: sp.counts, ...(sp.gap ? { gap: sp.gap.gap } : {}) } };
    if (log) try { weaveEntry(log, { cell: "EVA·Figure", kind: "read_comparison", addr: `${id}:cmp${cmp.runs}`, body: { thread: id, sentences: parse.length, pronouns: r.pronouns, paired: r.paired, counts: r.counts, ms: cmp.last.ms, disagreements: r.items.filter((x) => x.kind === "conflict" || x.kind === "chat_none").slice(0, 20).map((x) => ({ kind: x.kind, pronoun: x.pronoun, order: x.order, chat: x.chat, canonical: x.canonical })), speakers: { mentions: sp.mentions, paired: sp.paired, counts: sp.counts, refs: sp.refs, ...(sp.gap ? { gap: sp.gap } : {}), disagreements: sp.items.filter((x) => x.kind === "conflict" || x.kind === "chat_none").slice(0, 20).map((x) => ({ kind: x.kind, pronoun: x.pronoun, role: x.role, chat: x.chat, canonical: x.canonical })) } } }); } catch { /* the record is additive */ }
  };
  const queueCompare = () => { if (!cmp.on || cmpPending) return; cmpPending = true; cmpChain = cmpChain.then(async () => { cmpPending = false; try { await runCompare(); } catch (e) { cmp.errors++; cmp.lastError = String(e?.message ?? e).slice(0, 160); } }); };
  const compareState = () => (cmp.on ? { on: true, runs: cmp.runs, errors: cmp.errors, last: cmp.last, ...(cmp.lastError ? { lastError: cmp.lastError } : {}) } : { on: false, how: "off by default; CHAT_COMPARE=1 reads each thread's text by the canonical read after the reply and counts where the chat's pronoun binding and the canonical read's agree" });
  // EVERY TURN IS WRITTEN, with the names it brought up and anything it took back: the log is the state, and the next turn reads where we are off it
  const snapshot = () => ({ facts: parse.length, referents: cast?.referents?.length ?? 0, topic: lastTopic?.name ?? null, asked: asked?.kind ?? null, pending: pending?.gap ?? null, withdrawn: withdrawn.size, binding: lastBinding ? `${lastBinding.pron ?? ""}=${lastBinding.label}` : null, told: told.size });
  const stepOf = (x) => { const { step, read, rows, ...rest } = x ?? {}; const o = { step }; for (const [k, v] of Object.entries(rest)) if (v == null || typeof v === "string" || typeof v === "number" || typeof v === "boolean" || (Array.isArray(v) && v.length <= 12)) o[k] = typeof v === "string" ? v.slice(0, 200) : v; return o; };
  const ledgerAdd = (message, r, before, mk) => {
    const e = { n: ledger.length + 1, at: now().toISOString(), message: String(message ?? "").trim(), marks: mk?.marks ?? [], aboutChat: !!mk?.aboutChat, words: mk?.words ?? null, act: r.acts ? { working: r.acts.working ?? null, open: !!r.acts.open, alternatives: r.acts.alternatives ?? [] } : null,
      reply: { text: String(r.text ?? ""), type: r.type ?? null, handled: !!r.handled, gap: r.gap ?? null, from: r.from ?? null }, steps: (Array.isArray(r.trace) ? r.trace : []).map(stepOf), tools: (Array.isArray(r.tools) ? r.tools : []).map((x) => ({ name: x.name, args: x.args, result: x.result })), claimIds: (r.thought?.claims ?? []).map((c) => c.id), before, after: snapshot(), wp: where.position(), paired: !!r.paired };   // paired: the message was the ANSWER to a question the chat put (its act below is the rebuilt question's, so this says what the message itself was)   // wp: the position this message's turn takes in the projection (it is recorded a moment after this entry is written), so the cursor can ask the projection for it
    ledger.push(e);
    if (log) { try { weaveEntry(log, { cell: "REC·Figure", kind: "discourse", addr: `${id}:d${e.n}`, body: { thread: id, ...e } }); } catch { /* the log is not there: the ledger still holds in this thread */ } }
  };
  // a question framed in a phrase ("what's the deal with ...") is read as the phrase when a dictionary has it; every request goes through the privacy door
  let lastStoryAsk = null;   // the last thing a story was asked about, so "another one" has something to be another of
  // the slot a phrase reading left open, and what has filled one; the phrases and their context are kept in pharos (phrase-memory.mjs)
  let slotNow = null, phraseMemory = null; const slotsHeld = new Map();
  const withPhrase = async (r, message, from) => {
    if (!process.env.FOLD_PHRASES || !r) return r;
    const PV = await import("./privacy.mjs"); phraseMemory ??= await openPhraseMemory(logDir());
    if (slotNow && r.type === "read") {
      const was = slotNow, next = was.fresh; was.fresh = false;
      // the beings are looked up afresh: the thread's reading is folded again with every message, and a being's id may not outlast that
      let v; try { const said = await clausesFor(parse.slice(from), cast, { thread: parse }), of = (await clausesFor(parse.slice(0, from).filter((p) => p.text === was.of.sentence), cast, { thread: parse })).find((c) => c.pred === was.of.pred); v = fitSlot({ ...was, of: of ?? was.of }, said, { next }); } catch (e) { return { ...r, trace: [...(r.trace ?? []), { step: "slot", ok: false, gap: String(e?.message ?? e).slice(0, 120) }] }; }
      phraseMemory.note("slot_fit", `slot:${was.of.sentence}:${Date.now()}`, { of: was.of.sentence, said: message, ...v });
      if (v.fit === "no") return r;
      slotsHeld.set(was.of.sentence, v); if (v.fit === "filled") slotNow = null;
      return { ...r, slot: v, text: v.fit === "filled" ? `That answers why: “${was.of.sentence}” You said: “${v.by}”` : `I'm holding “${v.by}” as the likely reason for “${was.of.sentence}”, not as a settled one.`, trace: [...(r.trace ?? []), { step: "slot", fit: v.fit }] };
    }
    if (slotNow) slotNow.fresh = false;
    const out = await phraseMeaning(r, message, { parse, cast, rowsOf: (x) => parser.rowsOf(x) ?? [], memory: phraseMemory, background: PV.allowed("loc"), archive: PV.allowed("archive"),
      slot: async (gloss, told) => (slotOfGloss(gloss) ? openSlot(await clausesFor(told, cast, { thread: parse }), { held: slotsHeld }) : null) });
    if (out.slot) { slotNow = { ...out.slot, fresh: true }; phraseMemory.note("slot_open", `slot:${out.slot.of.sentence}:${Date.now()}`, { slot: out.slot.slot, of: out.slot.of.sentence, question: message }); }
    return out;
  };
  let booksJust = null;
  const talkLog = [];   // what was said both ways, as shown: the model's talk follows on from it
  let figureNow = null;   // who a name fold last answered with, and the books' sentences about them
  // A FILE (or a very long pasted text) IS READ AS CONTENT, never taken for something said to the chat: seen 2026-12-05, a 6,000-letter attachment answered
  // "We haven't talked about anything yet." It goes in as its own source's words, and what it speaks of most is said back; no model is handed it.
  // DECLARED, typed in: how long a pasted message is before it counts as a text, and how many names are said back.
  let lastFile = null;   // the sentences of the text last handed over
  const readText = async (text) => {
    const from = parse.length, r = await say(text, { given: "your file" }); if (r) lastFile = { from, to: parse.length }; if (!r) return { type: "read", handled: true, text: "I found no sentences in that to read.", sentences: 0, facts: [] };
    const seen = new Map(); for (const p of parse.slice(from)) for (const x of p.rows) if (x.upos === "PROPN") seen.set(x.form, (seen.get(x.form) ?? 0) + 1);
    const top = [...seen].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([w]) => w), n = parse.length - from;
    return { ...r, type: "read", handled: true, text: `I read it: ${n} ${n === 1 ? "sentence" : "sentences"}.${top.length ? ` The names that come up most are ${top.join(", ")}.` : ""} What would you like to know about it?` };
  };
  // THE LANGUAGE IS DECIDED ONCE, AT THE DOOR (the owner, 2026-12-07: "get all these readers in here", "we should reply in the language the
  // system thinks the user is talking in"). `talk` is the language of the last message the gate could place; a message it cannot place (a name,
  // a number, "ok") keeps it. Anything not English goes to that language's own reader and fold, a typed text and an attached one alike (an
  // attachment used to skip the gate and was read as English: found 2026-12-07, Arabic attached, then "Nothing has been read in arb yet").
  let talk = "eng";
  const placed = async (t) => {
    if (!READING.placeLanguage || t.startsWith("/")) return null;
    try {
      const g = await READING.placeLanguage(t.slice(0, 600), { thread: talk });
      if (g?.language) return g.language;
      // THE SAME WORDS ASKED OF THE OTHER LANGUAGES' PRIORS (language-place.mjs). It used to name the language and refuse to read ("Marie a payé le loyer"); for a person who switches
      // mid-conversation that is a refusal of what they just said, so one language holding every word is taken. Several candidates are not: the chat still asks.
      const p = langPlace && (await identifierWorks()) ? langPlace.placeByPriors(langPlace.readableWords(parser.rowsOf(t) ?? []), t, { declared: "eng", declaredKnows: (w) => wordKnown({ form: w }) }) : null;
      return p?.language ?? null;
    } catch { return null; }
  };
  const langThreadFor = (lang) => langThreads.get(lang) ?? langThreads.set(lang, makeLangThread({ lang, hl, onRead: keptAs(lang) })).get(lang);
  // question marks, by the scripts that write them (punctuation, not words)
  const asksIn = (t, lang) => ["?", "？", "؟", "፧", "﹖", "︖", "⸮"].some((m) => t.endsWith(m)) || t.includes("՞") || ((lang === "ell" || lang === "grc") && (t.endsWith(";") || t.endsWith("\u037e")));
  // ONE CONVERSATION, SEVERAL LANGUAGES (the owner, 2026-12-07: "remember we can swap languages mid stream"). What was said in one language
  // stays answerable after a switch. When the language being asked in cannot answer, the question is worded in each other language that holds
  // something (the small model words it, which only decides where to LOOK); the answer is that fold's own, in the words it was told in, and
  // says which language those are so the page can offer to translate them.
  const holding = async (except) => {
    const out = [];
    if (except !== "eng" && parse.some((p) => !givenAt.has(p.order) || givenAt.get(p.order) === "your file")) out.push("eng");
    for (const [l, p] of langThreads) if (l !== except) { const lt = await p; if (!lt.gap && lt.state().sentences > 0) out.push(l); }
    return out;
  };
  const askElsewhere = async (question, except, { orGap = false } = {}) => {
    let unanswered = null;
    for (const other of await holding(except)) {
      const q = await translate(question, other); if (!q.ok) continue;
      const asked = asksIn(q.text, other) ? q.text : `${q.text}?`;
      const r = other === "eng" ? await turnCompared(asked, { _inner: true }) : await (await langThreadFor(other)).ask(asked);
      if (r && r.handled !== false && !r.gap && r.type !== "read" && r.text) return { ...r, cites: r.cites ?? (r.evidence ?? []).map((e) => ({ label: "what you told me", quote: e.sentence })), spanLanguage: other, askedAs: asked };
      if (other === "eng" && r?.text) unanswered = { ...r, spanLanguage: "eng", askedAs: asked };
    }
    return orGap ? unanswered : null;
  };
  // WHAT THE CHAT CAN DO IN ANY LANGUAGE (pivot.mjs): the message is rendered into English only to decide and to compute; the reply is in the person's
  // language, a source is their language's own Wikipedia, and the model's talk is checked on their language's rows. null: the fold's own reply stands.
  const inTheirWords = async (text, lang, fold) => {
    const p = await rowsOfFor(lang).catch(() => null); if (!p?.rowsOf) return null;
    const theirs = p.rowsOf(text) ?? [], pv = await pivot(text, theirs), step = { step: "pivot", ...(pv.ok ? { english: pv.text } : { gap: pv.why }) };
    if (!pv.ok) return null;
    const en = parser.rowsOf(pv.text) ?? [], code = wikiCode(lang), name = languageName(lang), word = (r) => String(r.lemma ?? r.form).toLowerCase();
    const reply = (x) => ({ question: text, tools: [], cites: [], handled: true, language: lang, foreign: true, trace: [step], ...x });
    const worded = async (english) => { const t = await translate(english, lang); return t.ok ? t.text : english; };
    // sums and dates: computed from the English rendering, said in their number and date forms
    const sum = compute(pv.text) ?? calculate(en);
    if (sum && !sum.error) { const v = sum.display ? await worded(sum.display) : sum.value.toLocaleString(code, { maximumFractionDigits: 9 }); return reply({ type: "calculation", text: `${v}.`, calc: { expression: sum.expression, value: v, by: "arithmetic" } }); }
    const day = en.some((r) => ["day", "date"].includes(word(r))) ? dateIn(en, now()) : null;
    if (day) return reply({ type: "time", text: `${day.toLocaleDateString(code, { weekday: "long", year: "numeric", month: "long", day: "numeric", timeZone: "UTC" })}.` });
    const answered = fold?.handled && fold.type === "answer";
    // what follows from what was told in this language (reason.mjs), reasoned on checked renderings and quoted in the person's own words
    const there = (langTold.get(lang) ?? []).slice(-12);
    if (asksIn(text, lang) && there.length) {
      const told = [];
      for (const s of there) { if (!rendered.has(s)) { const x = await pivot(s, p.rowsOf(s) ?? []); rendered.set(s, x.ok ? x.text : null); } const e = rendered.get(s); if (e) told.push({ order: told.length, offset: 0, text: e, rows: parser.rowsOf(e) ?? [], original: s }); }
      const got = told.length ? await reasonReply(pv.text, { told, cast: referentsInOrder(told, { commonNoun, genderOf }), rowsOf: (x) => parser.rowsOf(x) ?? [], janus, ties: await wordTies() }) : null;
      if (got) {
        const yours = got.rests.map((e) => told.find((t) => t.text === e)?.original).filter(Boolean), head = got.name === null ? null : ["Yes", "No", "Not any more", "You"].includes(got.name) ? await worded(`${got.name}.`) : `${got.name}.`;
        return reply({ type: "answer", text: [head, ...yours.map((o) => `“${o}”`)].filter(Boolean).join(" "), evidence: yours.map((t) => ({ text: t })), cites: [{ label: "what you told me" }] });
      }
    }
    const aboutTold = asksIn(text, lang) && there.length > 0 && !!groundOf(en, there.map((s, order) => ({ order, text: s, rows: parser.rowsOf(rendered.get(s) ?? "") ?? [] })), { given: () => false });
    const to = await route({ message: pv.text, rows: en, reply: answered ? { type: "recall" } : fold ?? { type: "relational", handled: false }, spokeLast: talkLog.at(-1)?.voice === "model", before: talkLog.at(-1)?.you ?? "", aboutTold, saidBefore: there.map((s) => rendered.get(s) ?? s), direct });
    if (to?.say === "ack") return null;
    if (to?.say) return reply({ type: "self", from: "my own description", text: await worded(to.say === "reach" ? reachText() : selfText()) });
    if (to?.talk) {
      const t = await modelTalk({ message: text, shape: to.talk, history: talkLog.slice(-4), told: [], rowsOf: (x) => p.rowsOf(x) ?? [], split: (x) => splitSentences(x).map((c) => c.text), language: name });
      if (t.ok) return reply({ type: to.talk === "told" ? "read" : "talk", text: t.text, voice: "model", model: t.model, mark: await worded(markOf(to.talk, `“${t.model}”`, t.model)), facts: fold?.facts ?? [], referents: [], sentences: fold?.sentences ?? 0 });
    }
    if (!answered && asksIn(text, lang) && know && en.some((r) => ["who", "whom", "what", "when", "where", "why", "how", "which"].includes(word(r)))) {
      const w = await sourceAnswer(text, { rows: theirs, getJson: getJson ?? fetchJson, split: (x) => splitSentences(x).map((c) => c.text), wiki: code, ...(getJson ? { getText: null } : {}) });
      step.source = w.ok ? w.title : w.gap;
      if (w.ok) return reply({ type: "answer", from: w.source, voice: "source", text: `${w.source}, “${w.title}”: ${w.quote}`, evidence: [{ order: null, text: w.quote, given: w.source }], cites: [given(w.source, { id: w.title, url: w.url, quote: w.quote })] });
    }
    return null;
  };
  const inOtherLanguage = async (text, lang, { attached, mouth = false, direct = false }) => {
    const lt = await langThreadFor(lang), name = languageName(lang), step = { step: "language", language: lang, gap: lt.gap ? "no_codec" : null };
    // THE ORGANS IN THEIR LANGUAGE (organs.mjs): read by that language's own marks, steered by its own word counts, answered in its own calendar
    if (!attached && !lt.gap) {
      const reader = await rowsOfFor(lang).catch(() => null);
      if (reader?.rowsOf) {
        const rows = reader.rowsOf(text) ?? []; keptAs(lang)(text, rows, reader.by ?? null);
        const got = askOrgans(rows, { stem: lang, rowsOf: reader.rowsOf, now: now() });
        turnRead = { message: text, steering: got.steering, from: parse.length, language: lang };
        if (got.made) {
          const shown = { ...organReply(got.made), question: text, language: lang, evidence: [], trace: [step, { step: "organ", organ: got.made.organ }], tools: [{ name: got.made.tool, args: { what: got.made.kind }, result: got.made.ok ? got.made.text : `gap: ${got.made.gap}` }] };
          record("turn", { n: where.position(), said: text, reply: shown.text, kind: shown.type, handled: shown.handled !== false, gap: shown.gap ?? null, about: [], cites: shown.cites, language: lang, drafted: null, translatedBy: null, asked_as: text, value: null });
          return shown;
        }
      }
    }
    let r = null;
    // what was said in this language against something said earlier in it is said, in the person's own words (as for English: withEarlier). The chat's own lead is kept short
  // and claims nothing about which it goes by: a longer one came back from the small translator saying the opposite ("I'll go by what you said before").
    const earlierLine = async (lead) => { const t = !process.env.FOLD_MOUTH_ASKED || mouth ? await translate(lead, lang) : { ok: false }; return t.ok ? t.text : lead; };
    const withTheirs = async (reply) => {
      const old = reply && asksIn(text, lang) && !lt.gap ? lt.against(new Set((reply.evidence ?? []).flatMap((e) => [e.order, e.text, e.sentence]).filter((x) => x !== null && x !== undefined))) : null;
      return old && !String(reply.text).includes(old.text) ? { ...reply, text: `${reply.text} ${await earlierLine("But earlier you said:")} “${old.text}”`, evidence: [...(reply.evidence ?? []), { order: old.order, text: old.text }] } : reply;
    };
    // a question: this language's own fold first, then what was said in another (a language with no reader can still ask about those)
    if (!attached && asksIn(text, lang)) {
      if (!lt.gap) r = await lt.ask(text);
      const empty = lt.gap || !(lt.state().sentences > 0);
      if (!r?.handled) r = (await askElsewhere(text, lang, { orGap: empty })) ?? r;
    } else if (!lt.gap) {
      const s = await lt.say(text), n = s?.sentences ?? 0;
      if (n) (langTold.get(lang) ?? langTold.set(lang, []).get(lang)).push(text);
      const all = lt.state().sentences, old = n && !attached ? lt.against(new Set(Array.from({ length: n }, (_, i) => all - n + i))) : null;
      if (old) {
        const shown = { question: text, tools: [], type: "read", handled: true, language: lang, foreign: true, sentences: n, text: `${await earlierLine("Okay. But earlier you told me:")} “${old.text}”`, evidence: [{ order: old.order, text: old.text }], cites: [{ label: "what you told me" }], trace: [step, { step: "said_earlier", order: old.order }] };
        talkLog.push({ you: text, it: shown.text, voice: null });
        record("turn", { n: where.position(), said: text, reply: shown.text, kind: "read", handled: true, gap: null, about: [], cites: shown.cites, language: lang, drafted: null, translatedBy: null, asked_as: null, value: null });
        return shown;
      }
      r = { type: "read", handled: true, sentences: n, facts: [], referents: [], text: attached ? `I read it: ${n} ${n === 1 ? "sentence" : "sentences"}. What would you like to know about it?` : n ? "Okay, I understand." : "I read that, but I found nothing in it to keep." };
    }
    if (!attached && !lt.gap && modelName() && (!process.env.FOLD_MOUTH_ASKED || mouth)) {
      let richer = null; try { richer = await inTheirWords(text, lang, r); } catch (e) { console.error("in their words:", String(e?.message ?? e).slice(0, 160)); }
      if (richer) richer = await withTheirs(richer);
      if (richer) {
        talkLog.push({ you: text, it: richer.text, voice: richer.voice ?? null });
        record("turn", { n: where.position(), said: text, reply: richer.text, kind: richer.type, handled: true, gap: null, about: [], cites: richer.cites.slice(0, 6), language: lang, drafted: null, translatedBy: null, asked_as: null, value: richer.calc?.value ?? null });
        return richer;
      }
    }
    if (!r) {
      // A CODEC THAT IS CATALOGUED BUT NOT INSTALLED IS NOT "NO CODEC" (as the reader's gate says it): the gap names the licence and the command that builds it
      const cs = (await import("../../Zenodotus/native/adapters/text/grammar-ud.js")).codecStatus(lang);
      r = cs.pointed && !cs.held
        ? { type: "unread", handled: false, gap: "codec_not_vendored", text: `That looks like ${name}. A reader for it is catalogued (${cs.licence ?? "licence not redistributable"}) but not installed on this machine, so I haven't read it. ${cs.why ?? ""}`.trim() }
        : { type: "unread", handled: false, gap: "no_codec", text: `That looks like ${name}, but I have no reader for it, so I haven't read it.` };
      if (r.gap === "codec_not_vendored") step.gap = r.gap;
    }
    let shown = { question: text, tools: [], cites: [], ...r, language: lang, foreign: true, trace: [{ ...step, ...(r.spanLanguage ? { answeredFrom: r.spanLanguage, askedAs: r.askedAs } : {}) }] };
    // an answer is the copied words of what was said, already in that language: only the chat's own words are worded in it
    // a reply that carries a command to type is left as written
    if (r.gap === "codec_not_vendored") shown = { ...shown, language: "eng", wanted: lang };
    else if (!(r.type === "answer" && r.spanLanguage !== "eng")) {
      // FOLD_MOUTH_ASKED holds here too: a host with a switch for the voice gets the model's wording only for a message that asks for it
      const t = !process.env.FOLD_MOUTH_ASKED || mouth ? await translate(r.text, lang) : { ok: false, why: "the voice was not asked for" };
      shown = t.ok ? { ...shown, text: t.text, original: r.text, translatedBy: t.by } : { ...shown, language: "eng", wanted: lang, translationGap: t.why };
    }
    shown = await withTheirs(shown);
    record("turn", { n: where.position(), said: attached ? `(attached, ${text.length} characters)` : text, reply: shown.text, kind: shown.type, handled: shown.handled !== false, gap: shown.gap ?? null, about: [], cites: [], language: shown.language, drafted: shown.original ?? null, translatedBy: shown.translatedBy ?? null, asked_as: null, value: null });
    return shown;
  };
  const turnCompared = async (typed, opts) => {
    const door = process.env.FOLD_NET ? await import("./privacy.mjs") : null, heldAtStart = door?.heldBack() ?? 0;
    if (!opts?._inner) {
      const whole = String(typed ?? "").trim(), attached = !!opts?.attached || whole.length > 1500;
      // A MESSAGE THAT CHANGES LANGUAGE PART WAY is taken sentence by sentence, each in its own language
      if (!attached && !opts?._part && !whole.startsWith("/")) {
        const parts = splitSentences(whole, { abbreviations: abbr(whole) }).map((c) => c.text.trim()).filter(Boolean);
        if (parts.length > 1) {
          const langs = []; for (const x of parts) langs.push(await placed(x));
          if (new Set(langs.filter(Boolean)).size > 1) {
            const replies = []; for (const x of parts) { const r = await turnCompared(x, { ...opts, _part: true, onPart: undefined }); if (r?.text) replies.push(r); }
            const last = replies.at(-1);
            return last ? { ...last, question: whole, text: replies.map((r) => r.text).join(" "), cites: replies.flatMap((r) => r.cites ?? []), evidence: replies.flatMap((r) => r.evidence ?? []) } : null;
          }
        }
      }
      const lang = whole ? await placed(whole) : null;
      if (lang) talk = lang;
      if (attached) opts?.onStatus?.("Reading your text…");
      // a text is read in its own language; a message goes where the person is talking, unless the gate cannot place it and its letters are plain English's to try
      if (whole && talk !== "eng" && !whole.startsWith("/") && (lang || !attached)) return inOtherLanguage(whole, talk, { attached, mouth: opts?.mouth, direct: opts?.direct === true });
      if (attached) return readText(String(typed ?? ""));
    }
    // typed shortcuts are read through the dictionary; what was typed is kept in the log beside what was read
    let message = typed, readAs = null;
    if (process.env.FOLD_VARIANTS) { try { phraseMemory ??= await openPhraseMemory(logDir()); const v = await readThrough(String(typed ?? "").trim(), { seen: (w) => classifyWord(w, { posPrior: pr.posPrior })?.total ?? 0, memory: phraseMemory }); if (v.changed.length) { message = v.text; readAs = v.changed; phraseMemory.note("phrase_met", `variant:${Date.now()}`, { typed: String(typed), read: v.text, changed: v.changed }); } } catch (e) { console.error("variants:", String(e?.message ?? e).slice(0, 160)); } }
    const at = where.position(), m0 = markLog.length, before = snapshot(), answeredBefore = lastRef;
    const parsedBefore = parse.length;
    // THE ORGANS (organs.mjs): a date, a time or a word in another script is worked out here, before any route that would look it up, read it into the thread, or make a story of it
    const asked0 = String(message ?? "").trim(), organsRead = asked0.startsWith("/") ? null : askOrgans(parser.rowsOf(asked0) ?? [], { now: now(), compute, text: asked0 }), made = organsRead?.made ?? null;
    if (organsRead && !opts?._inner) turnRead = { message: asked0, steering: organsRead.steering, from: parse.length };
    // a story asked for is made, not looked up: it never goes through the doors, and nothing in it is read into the thread
    const another = !!lastStoryAsk && anotherAsked(parser.rowsOf(String(message ?? "").trim()) ?? []);
    let story = null; if (!made && process.env.FOLD_PHRASES) { try { story = await storyReply(another ? lastStoryAsk : String(message ?? "").trim(), { parse, cast, refForms: (ref) => (engine.S.refByRef?.get(ref)?.forms ?? []).map(([f]) => f), rowsOf: (x) => parser.rowsOf(x) ?? [], dir: process.env.CHAT_PHAROS_DIR ?? path.join(os.tmpdir(), "fold-chat") }); } catch (e) { console.error("story:", String(e?.message ?? e).slice(0, 200)); } }
    if (story) lastStoryAsk = another ? lastStoryAsk : String(message ?? "").trim();
    // a question about the file just handed over is answered from the file, before any door or library (file-ask.mjs)
    let filed = made ? { ...organReply(made), question: asked0, evidence: [], trace: [{ step: "organ", organ: made.organ }], tools: [{ name: made.tool, args: { what: made.asked ?? made.kind }, result: made.ok ? made.text : `gap: ${made.gap}` }] } : null; if (!made && !story && lastFile) { try { filed = fileReply(String(message ?? "").trim(), { file: lastFile, parse, cast, label: (ref) => engine.S.refByRef?.get(ref)?.forms?.[0]?.[0] ?? null, rowsOf: (x) => parser.rowsOf(x) ?? [] }); } catch (e) { console.error("from the file:", String(e?.message ?? e).slice(0, 160)); } }
    // an open textbook asked for ("is there an open textbook on grammar?") is looked for in the eCampusOntario catalogue, behind the privacy setting (textbook-source.mjs)
    let shelf = null; if (!story && !filed && process.env.FOLD_TEXTBOOKS) { try { shelf = await textbookReply(String(message ?? "").trim(), { rowsOf: (x) => parser.rowsOf(x) ?? [] }); } catch (e) { console.error("textbooks:", String(e?.message ?? e).slice(0, 160)); } }
    // a name asked with a title ("who is king Leopold?") has several possible beings: they are gathered and the library folded around them before any door is taken
    let named = null; if (!story && !filed && !shelf && process.env.FOLD_NAMES) { try { phraseMemory ??= await openPhraseMemory(logDir()); const text = String(message ?? "").trim();
      // THE PERSON'S OWN SOURCES COME BEFORE THE BOOKS TOO (found live 2026-12-09: "Who is Ada Lovelace?" spent 33 s gathering from the books before the person's own record of her was ever asked): where the belief says the
      // conversation draws on their own sources and one of them holds the name, the name-fold is not run for it.
      const ownHas = async () => {
        if (!ownNow().length || !know || opts?.register === "world") return false;
        const rows = parser.rowsOf(text) ?? [], { names } = aboutWords(rows); if (!names.length || (opts?.register !== "own" && where.register(names)?.register === "world")) return false;
        const got = await sourceAnswer(text, { rows, getJson: async () => null, split: (x) => splitSentences(x, { abbreviations: abbr(x) }).map((c) => c.text), own: ownNow(), ownOnly: true, identity: true, thought: async () => ({ article: null, kind: "general" }), pick: async () => null, rank: async (_q, i) => i });
        return !!got.ok;
      };
      named = (await ownHas()) ? null : await nameReply(text, { rowsOf: (x) => parser.rowsOf(x) ?? [], prefetch: (xs) => together(xs), split: (x) => splitSentences(x, { abbreviations: abbr(x) }).map((c) => c.text), memory: phraseMemory, onStatus: opts?.onStatus ?? null }); } catch (e) { console.error("name fold:", String(e?.message ?? e).slice(0, 200)); } }
    // who a name fold answered with enters the thread as the source's, so "he" in the next message has someone to point to
    if (named?.who) { figureNow = named.who; try { const line = `${named.who.label} was ${named.who.description.split(" (")[0]}.`; await say(line, { given: "Wikidata" }); setQid([named.who.label], named.who.id); lastTopic = { name: named.who.label }; remember(named.who.label); const rr = refByForm(named.who.label); if (rr) givenPersons.add(rr); } catch (e) { console.error("name into the thread:", String(e?.message ?? e).slice(0, 160)); } }
    const toldBefore = parse.length;
    let books = null; if (!made && !story && !named && figureNow && String(message ?? "").trim().endsWith("?")) { const rows = parser.rowsOf(String(message).trim()) ?? []; if (rows.some((x) => x.upos === "PRON" && ["he", "she", "him", "her", "his"].includes(String(x.form).toLowerCase()))) books = fromBooks(figureNow, rows, { rowsOf: (x) => parser.rowsOf(x) ?? [] }); }
    // "how do you know that?" straight after an answer from the books: the books are named, the answer is not read out again (DECLARED, English)
    if (!made && !books && booksJust && ((ls) => ls.includes("how") && ls.includes("know") && ls.includes("you"))((parser.rowsOf(String(message ?? "").trim()) ?? []).map((x) => String(x.lemma).toLowerCase()))) books = { type: "identity", handled: true, text: `Those sentences are from books on this computer: ${booksJust.join("; ")}. Wikidata is where I got who the different ones are. They are what those writers said, not something I checked.`, cites: [], trace: [{ step: "from_books", asked: "source" }] };
    booksJust = books?.books ?? null;
    let r = shelf ?? filed ?? story ?? named ?? books ?? (await turn(message, opts));
    if (readAs && r) r = { ...r, trace: [...(r.trace ?? []), { step: "variants", read: readAs }] };
    // a question about what was told, which the thread could not answer and no door was opened for: the gap is named about it
    if (process.env.FOLD_GROUND && !filed && !shelf && !story && !named && r && String(message ?? "").trim().endsWith("?") && (r.handled === false || (r.trace ?? []).some((t) => t.step === "ground"))) { const g = groundOf(parser.rowsOf(String(message).trim()) ?? [], parse.slice(0, toldBefore), { given: notYours }); if (g && r.handled === false && !KEEPS_ITS_OWN_WORDS.has(r.gap)) r = { ...r, gap: "in_ground", text: groundGap(g), cites: [{ label: "what you told me" }], evidence: g.sentences.slice(-3).map((t) => ({ text: t })) }; } if (cmp.on && r?.type === "read") queueCompare();
    let turnSeen = null;
    if (r) {
      try { ledgerAdd(message, r, before, markLog[m0] ?? null); thinkAbout(ledger.length); if (answeredBefore && !answeredBefore.judged && answeredBefore.turn === ledger.length - 1) judgeRef(answeredBefore, OUT.verdictOf(false)); } catch { /* the ledger never breaks a reply */ }
      const text = String(message ?? "").trim(), rows = parser.rowsOf(text) ?? [], runs = []; let prev = -9;
      for (const x of rows) if (x.upos === "PROPN") { if (x.id === prev + 1) runs[runs.length - 1] += ` ${x.form}`; else runs.push(x.form); prev = x.id; }
      const told = r.type === "read" || r.type === "correction";
      // a name counts toward "he" or "she" only when something says which it could be (what the transcript already holds, the fold, or the given-name prior): "War and Peace" is not a he
      for (const name of runs) {
        const mine = name.toLowerCase().split(" "), seen = where.salient(at).find((g) => g.name.toLowerCase().split(" ").some((w) => mine.includes(w)));
        const ref = refByForm(name), being = ref ? cast.referents.find((b) => b.ref === ref) : null, cls = seen?.cls ?? (being ? classOfBeing(being) : null) ?? classOfWords(name.split(" "));
        if (cls === "m" || cls === "f") remember(name, { part: told ? "told" : "asked", cls, outside: !told && !!seen?.outside });
      }
      for (const o of withdrawn) if (!where.withdrawn().has(o)) record("revision", { at, order: o, was: parse.find((p) => p.order === o)?.text ?? null, by: text });
      const about = [...new Set([...runs, ...where.salient(at).filter((g) => g.last === at).map((g) => g.name)])];
      turnSeen = { n: at, said: text, about, drafted: r.text ?? "" };   // written once the words are final, below
    }
    // a yes-or-no question about what was told is answered plainly from referent-ID claims (yesno.mjs); nothing rewords it
    // what follows from what you told me comes first (reason.mjs), then a plain yes or no from one told claim
    let plain = null; if (process.env.FOLD_GROUND && !filed && !shelf && !story && !named && !books) { try { plain = await reasonReply(String(message ?? "").trim(), { told: parse.slice(0, toldBefore).filter((p) => !notYours(p.order)), cast, rowsOf: (x) => parser.rowsOf(x) ?? [], janus, ties: await wordTies() }); if (plain) r = { ...plain, tools: r?.tools ?? plain.tools ?? [], trace: [...(r?.trace ?? []), ...plain.trace] }; } catch (e) { console.error("reason:", String(e?.message ?? e).slice(0, 160)); } }
    if (!plain && process.env.FOLD_GROUND && !filed && !shelf && !story && !named && !books) { try { plain = await yesNoReply(String(message ?? "").trim(), { parse: parse.slice(0, toldBefore).filter((p) => !notYours(p.order)), cast, rowsOf: (x) => parser.rowsOf(x) ?? [] }); } catch (e) { console.error("yes or no:", String(e?.message ?? e).slice(0, 160)); } if (plain) r = { ...plain, tools: r?.tools ?? plain.tools ?? [], trace: [...(r?.trace ?? []), ...plain.trace] }; }
    // asked of a name that was only ever told as someone's owner, an answer about the one they own is not an answer about them
    if (process.env.FOLD_GROUND && !filed && !shelf && !story && !named && !plain && r?.handled !== false && String(message ?? "").trim().endsWith("?")) { const o = onlyAsOwner(parser.rowsOf(String(message).trim()) ?? [], parse.filter((p) => !notYours(p.order))); if (o) r = { ...r, type: "identity", handled: false, gap: "in_ground", text: `You haven't told me that about ${o.name}. What you did tell me: ${o.sentences.map((t) => `“${t}”`).join(" ")}`, cites: [{ label: "what you told me" }] }; }
    if (!filed && !shelf && !story && !named && !books && !plain) r = await withPhrase(r, String(message ?? "").trim(), parsedBefore);
    // THE MODEL'S TALK (talk.mjs): where a message calls for open talk, advice or writing, the model words the reply, marked as its own and checked
    let spoken = null;
    // EOT → MECHANICAL → PROSIFIED. The reading (the marks and the claims) has produced the reply's words as they stand (r.text: the mechanical layer: a source's own sentence, or the typed gap). Before any model is asked to
    // word it, that reply goes to the screen as a draft; the model's words, if they come in time (BUDGET.prosify), replace it, and if they do not, the draft IS the reply.
    const direct = opts?.direct === true;   // the person picked a model for this message: it gets the message, whatever the chat's own routes would have done with it
    const prosifying = !!(r && modelName() && (!process.env.FOLD_MOUTH_ASKED || opts?.mouth || direct) && !opts?._inner && (direct || (!r.slot && !filed && !shelf && !story && !books && !plain)));
    let prosifyLate = false;
    if (prosifying && String(r.text ?? "").trim() && !direct) { try { opts?.onDraft?.({ layer: "mechanical", text: r.text, type: r.type, handled: r.handled !== false, cites: (r.cites ?? []).slice(0, 6) }); } catch { /* a screen that cannot take a draft shows the reply when it comes */ } }
    const liveParts = { on: true };   // a model that is late may still be speaking when the draft has been made the reply: its parts are then not shown
    if (prosifying) {
      try {
        const text = String(message ?? "").trim(), rows = parser.rowsOf(text) ?? [], own = parse.filter((p) => !givenAt.has(p.order) && !withdrawn.has(p.order)), last_ = talkLog.at(-1);
        // a sum said in words: the model proposes the expression, the calculator works it out, and both are shown
        const sum = !["calculation", "time", "answer"].includes(r.type) ? await sumThought(text, rows) : null, worked = sum ? compute(sum) ?? calculate(parser.rowsOf(sum) ?? []) : null;
        if (worked && !worked.error) {
          const value = worked.display ?? worked.value.toLocaleString("en-US", { maximumFractionDigits: 9 });
          spoken = { ...r, type: "calculation", handled: true, gap: null, text: `${sum} = ${value}.`, calc: { expression: sum, value, by: "arithmetic" }, voice: "model", model: modelName(), mark: `The sum as ${modelName()} read your question, worked out by the calculator. Check it is the sum you meant.`, cites: [], evidence: [], trace: [...(r.trace ?? []), { step: "sum_thought", expression: sum }] };
        }
        const to = spoken ? null : await route({ message: text, rows, reply: r, spokeLast: last_?.voice === "model", before: last_?.you ?? "", saidBefore: [...own.filter((p) => p.order < toldBefore).map((p) => p.text), ...talkLog.map((h) => h.you)], lastShape: last_?.shape ?? null, aboutTold: !!groundOf(rows, own.filter((p) => p.order < toldBefore), { given: () => false }), direct });
        if (to?.say === "ack") spoken = { ...r, text: "Got it." };
        else if (to?.say) spoken = { ...r, type: "self", handled: true, gap: null, from: "my own description", cites: [], evidence: [], text: to.say === "help" ? helpText() : to.say === "reach" ? reachText() : `${rows.some((x) => ["person", "human"].includes(String(x.lemma ?? x.form).toLowerCase())) ? "No. " : ""}${selfText()}` };
        else if (to?.talk) {
          opts?.onStatus?.("Thinking…");
          const names = new Set(own.flatMap((p) => p.rows.filter((x) => x.upos === "PROPN").map((x) => String(x.lemma ?? x.form).toLowerCase())));
          // THE CONTEXT A DIRECT TURN IS GIVEN (opts.context). "record": ONLY the record, which Gary hands over as information (what the person told, and what the chat itself worked out) and no transcript at all. "transcript": the
        // conversation so far as turns (opts.transcript, every one, never cut) and nothing else: no record, no findings, the way a plain chat keeps its context. Left out: the usual, the last eight exchanges and the record.
        const ctxMode = opts?.context === "record" || opts?.context === "transcript" ? opts.context : null, chatHistory = ctxMode === "transcript" ? (opts.transcript ?? []) : ctxMode === "record" ? [] : talkLog.slice(-8);
        const said = await within(to.talk === "chat" ? BUDGET.chat : BUDGET.prosify, modelTalk({ message: text, shape: to.talk, window: ctxMode === "transcript" ? Infinity : 8, found: to.talk === "chat" && ctxMode !== "transcript" ? foundOf(r) : null, history: to.talk === "chat" ? chatHistory : talkLog.slice(-4), told: ctxMode === "transcript" ? [] : own.filter((p) => p.order < toldBefore).map((p) => p.text), names, rowsOf: (x) => parser.rowsOf(x) ?? [], split: (x) => splitSentences(x, { abbreviations: abbr(x) }).map((c) => c.text), persona, onPart: (p) => { if (liveParts.on) opts?.onPart?.(p); } }));
          if (said === TIMED_OUT) { liveParts.on = false; prosifyLate = true; r = { ...r, trace: [...(r.trace ?? []), { step: "prosify", gap: "too_slow", of: "talk", budget_ms: to.talk === "chat" ? BUDGET.chat : BUDGET.prosify }] }; }
          const t = said === TIMED_OUT ? { ok: false, why: "too_slow", refused: [] } : said;
          const step = { step: "talk", shape: to.talk, refused: t.refused?.length ?? 0, why: (t.refused ?? []).slice(0, 3).map((x) => x.why), ...(t.layer ? { layer: t.layer, model_why: t.why ?? null } : {}), ...(t.grade ? { sealed: t.grade } : {}) };
          // The person PICKED this model (direct): when it does not answer, the reply says so, in the chat's own template, with the reason. It is never the chat's own reply in its place (found 2026-12-11: DeepSeek picked, the
          // call failed, and the person was told "I can't do that" by the chat itself, which looked like the pick had been ignored).
          const failed = direct && to.talk === "chat" && (said === TIMED_OUT || !t.ok);
          if (failed) { const who = modelIs(modelName()).remote ? REMOTE.label : modelName(); spoken = { ...r, ...DERIVED_BY_CHAT, type: "talk", handled: false, gap: "model_did_not_answer", text: `${who} did not answer: ${said === TIMED_OUT ? `no reply within ${Math.round(BUDGET.chat / 1000)} seconds` : String(t.why ?? "no reason given").replace(/^[A-Z_]+: /, "")}. Nothing else answered in its place.`, voice: null, shape: "chat", model: modelName(), cites: [], evidence: [], from: null, trace: [...(r.trace ?? []), step] }; }
          else if (said === TIMED_OUT) { /* the mechanical reply stands */ }
          else if (t.ok) spoken = { ...r, ...(to.talk === "chat" ? DERIVED_BY_CHAT : {}), type: to.talk === "told" ? "read" : "talk", handled: true, gap: null, text: t.text, voice: "model", shape: to.talk, model: t.model, mark: markOf(to.talk, t.model), cites: [], evidence: [], from: null, trace: [...(r.trace ?? []), step] };
          else r = { ...r, trace: [...(r.trace ?? []), { ...step, gap: t.why }] };
        }
      } catch (e) { console.error("talk:", String(e?.message ?? e).slice(0, 200)); }
    }
    // FOLD_MOUTH_ASKED: a host with a switch for the voice. The model then words a reply only for a message that asks for it
    if (!spoken && prosifying && r.record && r.own) {   // a record of the person's own: said as one plain sentence by the model if it comes in time and holds nothing that is not in the record
      const worded = await within(BUDGET.prosify, wordRecord({ question: String(message ?? "").trim(), record: r.record, rowsOf: (x) => parser.rowsOf(x) ?? [] }));
      if (worded === TIMED_OUT) { prosifyLate = true; r = { ...r, trace: [...(r.trace ?? []), { step: "prosify", gap: "too_slow", of: "record", budget_ms: BUDGET.prosify }] }; }
      else if (worded.ok) spoken = { ...r, text: worded.text, voice: "model", model: worded.model, mark: `Worded by ${worded.model} from the record shown; every name and number in it is the record's.` };
      else r = { ...r, trace: [...(r.trace ?? []), { step: "prosify", gap: worded.gap, of: "record", ...(worded.gap === "too_slow" ? { budget_ms: BUDGET.prosify } : {}), ...(worded.brought?.length ? { brought: worded.brought } : {}) }] };
    }
    let shown = spoken ?? (!prosifying || prosifyLate ? r : await within(BUDGET.prosify, voice(r, String(message ?? "").trim(), { onPart: (p) => { if (liveParts.on) opts?.onPart?.(p); }, persona, parse: parse.filter((p) => !givenAt.has(p.order) && !withdrawn.has(p.order)), cast, refForms: (ref) => (engine.S.refByRef?.get(ref)?.forms ?? []).map(([f]) => f), rowsOf: (x) => parser.rowsOf(x), dir: process.env.CHAT_PHAROS_DIR ?? path.join(os.tmpdir(), "fold-chat") })).then((v) => {
      if (v !== TIMED_OUT) return v;
      liveParts.on = false; prosifyLate = true;   // the model is too slow: the mechanical reply, already shown as the draft, is the reply
      return { ...r, trace: [...(r.trace ?? []), { step: "prosify", gap: "too_slow", of: "voice", budget_ms: BUDGET.prosify }] };
    }));
    // a reply that went without a source because of the privacy setting says so (here, not in the server, so that the log holds it)
    const held = (door?.heldBack() ?? 0) - heldAtStart;
    if (shown && shown.handled === false && held > 0 && !String(shown.text).includes("local only")) shown = { ...shown, text: `${shown.text} (Your privacy settings held back ${held === 1 ? "a lookup" : `${held} lookups`}.)` };
    if (!opts?._inner) shown = withEarlier(shown, toldBefore, String(message ?? "").trim().endsWith("?"));
    // THE THREE LAYERS OF A REPLY, kept with it: the READING (EOT: the marks of the message, the claims it licensed), the MECHANICAL words (what the reading gives without a model), and the PROSIFIED words (the model's, only
    // when it spoke in time and its words differ). And the loop back: what the mouth said is READ again, and a name it brought that nothing in the thread, the question or the mechanical words held is noted as something the
    // MOUTH said (possible, never told, never a fact): a nomination for the mind to look up or leave, which the next step of the stream can take up.
    if (!opts?._inner && shown) {
      const mech = String(r?.text ?? "").trim(), fin = String(shown.text ?? "").trim(), prosified = shown.voice === "model" && fin && fin !== mech ? fin : null;
      let back = null;
      if (prosified) {
        try {
          const held = new Set([String(message ?? ""), mech, ...parse.filter((p) => !givenAt.has(p.order) && !withdrawn.has(p.order)).map((p) => p.text)].flatMap((t) => (parser.rowsOf(t) ?? []).map((x) => String(x.form).toLowerCase())));
          const introduced = [...new Set((parser.rowsOf(prosified) ?? []).filter((x) => x.upos === "PROPN" && !held.has(String(x.form).toLowerCase())).map((x) => String(x.form)))];
          back = { by: shown.model ?? modelName(), standing: "possible", introduced };
        } catch { back = null; }
      }
      const layers = { eot: { marks: markLog[m0]?.marks ?? [], claims: (r?.thought?.claims ?? []).map((c) => c.id), alternatives: shown.alternatives ?? r?.alternatives ?? [] }, mechanical: mech || null, prosified, prosify: { budget_ms: BUDGET.prosify, timed_out: prosifyLate }, ...(back ? { read_back: back } : {}) };
      const mine = ledger.at(-1); if (mine && mine.message === String(message ?? "").trim()) mine.layers = layers;   // the ledger keeps them, so a cursor over the turns shows each reply's three layers as they were
      shown = { ...shown, layers,
        ...(back?.introduced.length ? { trace: [...(shown.trace ?? []), { step: "mouth_said", introduced: back.introduced, by: back.by }] } : {}) };
    }
    // THE LOG SAYS WHAT WAS SHOWN. It used to be written before the yes/no door, the owner check, the phrase lookup and the model mouth rewrote the reply (found 2026-12-07: the log said "you haven't told me", the screen said "Yes").
    // asked in English about something told in another language: the same look elsewhere, before the log is written
    if (!made && !opts?._inner && shown && shown.handled === false && String(message ?? "").trim().endsWith("?") && langThreads.size) {
      const far = await askElsewhere(String(message).trim(), "eng");
      if (far) shown = { ...far, language: "eng", question: shown.question, trace: [...(shown.trace ?? []), { step: "language", language: "eng", answeredFrom: far.spanLanguage, askedAs: far.askedAs }] };
    }
    if (turnSeen && shown && !opts?._inner) record("turn", { n: turnSeen.n, said: turnSeen.said, reply: shown.text ?? "", kind: shown.type, handled: shown.handled !== false, gap: shown.gap ?? null, refines: shown.trace?.find((x) => x.step === "refined")?.turn ?? opts?.refines ?? null, about: turnSeen.about, cites: (shown.cites ?? []).slice(0, 6),
      asked_as: ["question", "calculation"].includes(shown.acts?.working) || turnSeen.said.endsWith("?") || shown.trace?.some((x) => x.step === "ellipsis") ? (shown.trace?.find((x) => x.step === "ellipsis")?.read_as ?? turnSeen.said) : null, value: shown.calc?.value ?? null,
      drew: shown.handled !== false && shown.type !== "read" && (shown.own || (shown.cites ?? []).length) ? { register: shown.own ? "own" : "world", source: shown.from ?? shown.cites?.[0]?.label ?? shown.door ?? null } : null,
      drafted: turnSeen.drafted === (shown.text ?? "") ? null : turnSeen.drafted });
    if (shown?.text && !opts?._inner) { talkLog.push({ you: String(message ?? "").trim(), it: shown.text, voice: shown.voice ?? null, shape: shown.shape ?? null }); if (talkLog.length > 12) talkLog.shift(); }
    return shown ? { ...shown, language: shown.language ?? "eng" } : shown;
  };
  // TRY A SOURCE (Settings): one typed source is asked one question, through the same reading and the same door as a real lookup, and what came back is shown as it is. Nothing is added to the setting by trying.
  const tryOwn = async ({ address, label, q } = {}) => {
    const r = parseSource(address, label); if (!r.ok) return { ok: false, gap: r.gap, why: r.why };
    const question = String(q ?? "").trim().slice(0, 300) || "what is the capital of france?";
    const { names, content } = aboutWords(parser.rowsOf(question) ?? []);
    const out = await ownPagesOf(r.source, { topic: [...new Set([...names, ...content])].join(" "), names, content }, webDoor);
    return { ok: out.pages.length > 0, source: { id: r.source.id, label: r.source.label, kind: r.source.kind, address: r.source.address, sends: sendsOf(r.source) }, question, words: { names, content },
      pages: out.pages.slice(0, 6).map((p) => ({ title: p.title, url: p.url, excerpt: String(p.text).slice(0, 260) })), gap: out.gap ?? null, scanned: out.scanned ?? null };
  };
  // the moment a message ARRIVES (before it waits its turn), a thought about it that is still on its way is stale: it is cancelled in `turn` below
  return { id, tryOwn, logged: async () => { await chain; return logGap; }, discourse: ({ at = null } = {}) => { const v = ideation?.view?.() ?? null, cut = at === null || at === undefined ? ledger.length : Math.max(0, Math.min(ledger.length, Math.trunc(Number(at)) || 0)), now_ = cut === ledger.length;   // `at`: a CURSOR over the turns (discourse.mjs, where.mjs): what the chat took the conversation to be about when turn `at` had ended
    return theoryOf({ ledger, at: cut, expectations, about: where.snapshot(cut ? (ledger[cut - 1].wp ?? cut) : 0), sources: { draws: where.draws(cut ? (ledger[cut - 1].wp ?? cut) : 0), leans: where.register([], cut ? (ledger[cut - 1].wp ?? cut) : 0), choices: where.choices(cut ? (ledger[cut - 1].wp ?? cut) : 0) }, held: { sentences: parse.map((p) => ({ order: p.order, text: p.text, given: givenAt.get(p.order) ?? null })), takenBack: Object.fromEntries(where.revisions().map((r) => [r.order, r.at])), beings: (cast?.referents ?? []).filter((b) => b.kind === "name").map((b) => ({ name: b.forms?.[0]?.[0] ?? null, kind: b.cls ?? null, first: b.first ?? 0 })) }, claims: v?.claims ?? [], claimsOn: !!v?.on, state: now_ ? snapshot() : (cut ? ledger[cut - 1].after : (ledger[0]?.before ?? snapshot())), threadId: id, learned: { rows: outcomeBook.rows(), ...OUT.metaView(outcomeBook, { seed: OUT.seedOf(id) }) } }); }, ledger: () => ledger.slice(), thoughtsDone: () => thinking, say: serial(say), ask: serial(ask), turn: ((run) => (message, opts) => { if (!opts?._inner) thoughtStop?.abort(); return run(message, opts); })(serial(turnCompared)), setPersona, engine, bindings, participants, provenance: () => Object.fromEntries(givenAt), compareDone: () => cmpChain, ideation, doors: () => doors.list(), state: () => ({ id, where: where.snapshot(), sentences: parse.length, referents: cast?.referents?.length ?? 0, text, janus: janus?.on ? "on" : (janus?.why ?? "not mounted"), compare: compareState(), priors: { nameGender: nameGenderGap ?? (nameGender && !nameGender.missing ? "loaded: titles, dictionary given-name senses, Wikidata given-name snapshot" : "loaded"), language: READING.readerFor ? "asked before a message is read (reading.js readerFor): a language it places that is not English, a language no codec reads, or a script no prior holds is a typed gap and nothing is read; a message it cannot place is read as this thread's declared English and the trace says so" : "not asked: readerFor is not in this checkout, so every message is read as English as before", corrections: !genderMod?.readCorrections ? "not remembered: the given-name prior (native/adapters/text/gender-of-words.js) is not in this checkout" : !log ? "not remembered: this thread has no log" : `${corrections?.size ?? 0} remembered from the log (what you told me in earlier threads)`, verbEquivalence: !verbOrgan ? "the verb-equivalents organ is not in this checkout" : verbEmbed ? "on (an embedder was handed in)" : embedMod ? "on demand, when the exact verb finds nothing: needs the local embedder (ollama nomic-embed-text); without it the trace says so and no verb is substituted" : "no embedder module" } }) };
}
