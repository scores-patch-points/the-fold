// native/chat/thread-lang.mjs: THE CHAT IN ANOTHER LANGUAGE (2026-11-29, the owner: "build the non English answering and wire it in where it needs to be").
//
// WHY. The chat thread reads English only: its parser, its gender priors and its question grammar are English, and a message placed in another language was a typed gap (`language_not_english`).
// The engine under it (engine.mjs) is not English: it folds UD rows into kāraka frames and answers a question by the role the question word asks for. What was English was the thread around it
// and, in the engine, three places (the parser, the question-word list, the inverted-auxiliary re-reading). With `lang`, the engine takes the parser of that language and reads the question word
// off the parser's own mark (PronType=Int|Rel), so a language with a UD parser can be asked who or what, and answered from its own fold.
//
// WHAT IT IS. One fold per language, built from the same pieces the English thread uses (rowsOfFor, splitSentences, mereologyBuilder, referentsInOrder, engine.ingest). Statements are read into
// the fold; a question is answered from it. An answer is the COPIED SPAN of the document that fills the role the question asks for, with its byte address: no model, nothing said that the text did not.
//
// WHAT IT DOES NOT DO (typed gaps, said, never silent):
//   no_codec        the language has no UD parser (rowsOfFor says so): nothing is read
//   no_question_word the question has no word the parser marks interrogative: a yes/no question is not answered here yet
//   no_answer       the fold holds no frame that fills the asked role for the participants the question names
//   Pronouns are not bound (no gender prior for the language: `genderOf` is null), a pronoun filler answers as the pronoun and says so. Sentences are cut with no abbreviation list for the language.
//
//   makeLangThread({ lang, hl }) -> { lang, say(text), ask(question), state() }   or  { gap }  when the language has no parser
import { makeEngine } from "./engine.mjs";
import { languageName } from "./translate.mjs";
import { rowsOfFor } from "../../Zenodotus/native/reading.js";
import { splitSentences } from "../../Zenodotus/native/adapters/text/spans.js";
import { priorsFor } from "../../Zenodotus/native/the-fold/read-core.mjs";
import { mereologyBuilder } from "../../Zenodotus/native/adapters/text/text-mereology.mjs";
import { referentsInOrder } from "../../Zenodotus/native/adapters/text/referents-in-order.mjs";
import { proformsOfParse } from "../../Zenodotus/native/adapters/text/gender-from-corpus.js";
import { classifyWord } from "../../Zenodotus/native/adapters/text/wordclass.js";

export async function makeLangThread({ lang, hl = "http://127.0.0.1:1", onRead = null } = {}) {
  if (!lang || lang === "eng") throw new TypeError("makeLangThread is for a language other than English; English has the full thread (makeThread)");
  const base = await rowsOfFor(lang);
  if (base.gap) return { gap: { gap: "no_codec", language: lang, detail: base.gap } };
  // what this fold reads is handed to whoever keeps the record (the chat writes it to the log, parse-log.mjs)
  const parser = onRead ? { ...base, rowsOf: (t, o) => { const rows = base.rowsOf(t, o); onRead(String(t ?? ""), rows, base.by ?? null); return rows; } } : base;
  let pr = null; try { pr = priorsFor(lang); } catch { pr = null; }
  const engine = await makeEngine({ hl, lang });
  const commonNoun = (t) => { const c = pr?.posPrior ? classifyWord(t, { posPrior: pr.posPrior }) : null; if (!c?.found || !(c.total > 0)) return false; const n = (u) => c.candidates.filter((x) => x.upos === u).reduce((a, x) => a + x.count, 0); return n("NOUN") > n("PROPN"); };
  const genderOf = () => null;   // no gender prior for this language: a pronoun is not steered by a name's lean, and the state says so
  const none = new Set();         // no abbreviation list for this language: sentences are cut by the splitter's own rules
  let text = "", parse = [], folded = -1;

  const refold = async () => {
    if (folded === parse.length) return;
    const whole = mereologyBuilder(text); for (const p of parse) whole.add(p);
    const cast = referentsInOrder(parse, { commonNoun, genderOf });
    await engine.ingest(text, { parse, mereology: whole.finish(), cast, proforms: proformsOfParse(parse), timing: {}, parseBy: parser.by ?? null, sentences: parse.map((p) => ({ text: p.text, offset: p.offset, order: p.order })), gaps: [] }, { chapters: [] });
    engine.S.ready = true; folded = parse.length;
  };

  /** say(statement) -> { type: "read", sentences, facts } : read into the fold, in order */
  async function say(statement) {
    const t = String(statement ?? "").trim(); if (!t) return null;
    const base = text ? text.length + 2 : 0; text = text ? `${text}\n\n${t}` : t;
    const first = parse.length;
    for (const c of splitSentences(t, { abbreviations: none })) {
      const rows = parser.rowsOf(c.text) ?? []; if (!rows.length) continue;
      parse.push({ order: parse.length, offset: base + c.offset, text: c.text, rows });
    }
    if (parse.length === first) { text = base ? text.slice(0, base - 2) : ""; return { type: "read", handled: true, language: lang, sentences: 0, facts: 0 }; }
    await refold();
    const facts = engine.S.frames.filter((f) => f.order >= first).length;
    return { type: "read", handled: true, language: lang, sentences: parse.length - first, facts };
  }

  /** ask(question) -> { type: "answer" | "unread", text, evidence, gap? } */
  async function ask(question) {
    const q = String(question ?? "").trim(); await refold();
    const gap = (g, why) => ({ question: q, type: "unread", handled: false, language: lang, gap: g, text: why, evidence: [] });
    if (!parse.length) return gap("no_answer", `Nothing has been read in ${languageName(lang)} yet.`);
    const r = await engine.answer(q, { polarity: true, neg: false }); if (process.env.GU_DEBUG) console.error(JSON.stringify({ wh: r.read?.wh, gap: r.read?.gap, kriya: r.read?.kriya, rows: r.read?.rows, filled: r.read?.filled, ans: r.answers.length }));
    if (!r.read?.wh) return gap("no_question_word", `The parser marks no interrogative word in this question (${languageName(lang)}); only questions that ask who, what, where, when, why or how are answered here.`);
    if (!r.read.gap) return gap("no_role", `The question word's role could not be read (${languageName(lang)}); nothing was answered.`);
    const top = r.answers.find((a) => !a.pronounOnly && a.answer?.length) ?? r.answers.find((a) => a.answer?.length);
    // what would have answered was denied later: the later sentence is the reply, quoted (the caller says the earlier one beside it: against)
    const denied = !top ? r.retracted?.at(-1) : null;
    if (denied) return { question: q, type: "answer", handled: true, language: lang, text: `“${parse[denied.by].text}”`, evidence: [{ order: denied.by, sentence: parse[denied.by].text }] };
    if (!top) return gap("no_answer", `The ${languageName(lang)} text read so far holds no sentence that fills the role asked for.`);
    const spans = top.answer.map((x) => x.text).filter(Boolean);
    return { question: q, type: "answer", handled: true, language: lang, text: spans.join(" "), evidence: [{ order: top.order, sentence: top.sentence, address: top.address }], pronoun: top.pronounOnly || undefined, trace: r.read.gapVia ?? null };
  }

  /** against(sentence orders or sentences) -> the earlier sentence one of them goes against (engine.revisions), in the person's own words, or null */
  const against = (rests) => (engine.S.ready ? engine.revisions().filter((x) => rests.has(x.by) || rests.has(parse[x.by]?.text)).map((x) => ({ order: x.order, text: parse[x.order]?.text })).at(-1) ?? null : null);

  return { lang, say, ask, against, state: () => ({ language: lang, sentences: parse.length, parseBy: parser.by ?? null, gaps: ["pronouns are not bound (no gender prior for this language)", "no abbreviation list for sentence cuts"] }) };
}
