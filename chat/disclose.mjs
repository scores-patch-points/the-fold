// native/chat/disclose.mjs — WHAT A REPLY IS MADE OF: every word of an answer parsed, and traced back to the text it came with.
//
// The screen asks (POST /api/disclose) with the answer and the originals the reply cites (a sentence the user told, a quote a giver
// returned). This reads both with the reader the chat itself reads with (reading.js: readerFor places the language, rowsOfFor parses;
// the cuts are adapters/text/spans.js) and says, for each word of the answer, where the same words stand in an original. No model, no
// second parser, no pattern over language.
//
// WHAT COUNTS AS "FOUND IN THE ORIGINAL" (declared, so it can be argued with). Words are compared on the reader's rows: the same word
// form, or (for a content word) the same dictionary form and part of speech. Punctuation is never sourced. A run of words in the same
// order is kept only when it holds a content word, so a lone "the" or "to" is never offered as provenance; a word with no such run has
// NO source here and the screen says so. For a reply the fold could not give (`strict`), a single word counts only when it is a name or
// a number: the rest of that sentence is the fold's own wording. A match says the word stands in the original, not that the original
// was the cause of the word: the screen words it that way.
import { rowsOfFor, readerFor } from "../../Zenodotus/native/reading.js";
import { splitSentences } from "../../Zenodotus/native/adapters/text/spans.js";
import { priorsFor, abbreviationsFor } from "../../Zenodotus/native/the-fold/read-core.mjs";
import { classifyWord } from "../../Zenodotus/native/adapters/text/wordclass.js";
import { PANINI_LABELS } from "../../Zenodotus/native/adapters/text/karaka-total.mjs";

export const LIMITS = Object.freeze({ body: 2000000, answer: 100000, source: 250000, sources: 24, sentences: 3000 });
const GATE = 1500;      // the language is asked of a text's opening: asking it of a whole long text parses all of it once for nothing
const BREATH = 20;      // sentences parsed between two turns of the process, so a long text does not hold up the chat's other requests
const breathe = () => new Promise((ok) => setImmediate(ok));
const CONTENT = new Set(["NOUN", "PROPN", "VERB", "ADJ", "ADV", "NUM", "X", "INTJ"]);
// punctuation is never sourced; a token the reader tags as punctuation that holds a letter or a digit is a word it mis-tagged, and is traced like one
const unsourced = (t) => (t.upos === "PUNCT" || t.upos === "SYM") && !/[\p{L}\p{N}]/u.test(t.form);   // regex-ok: asks whether the characters include any letter or digit, a property of the script and not of a language
const lc = (s) => String(s ?? "").toLowerCase();

/** where a row's word stands in its sentence: the reader's own offsets when they hold, else the next place the form stands (a cleaned or split sentence shifts them); null when it is not there.
 *  One written word that the reader reads as several (French "des" = "de" "les", Italian "della") gives each of them the written word's own place, and says what was written. */
function placed(text, rows) {
  const low = lc(text), same = low.length === text.length; let cursor = 0;
  const valid = (r) => Number.isInteger(r.start) && Number.isInteger(r.end) && r.start >= 0 && r.end > r.start && r.end <= text.length;
  const times = new Map(); for (const r of rows) if (valid(r)) times.set(`${r.start}:${r.end}`, (times.get(`${r.start}:${r.end}`) ?? 0) + 1);
  return rows.map((r) => {
    const form = lc(r.form);
    if (valid(r) && times.get(`${r.start}:${r.end}`) > 1 && !text.slice(r.start, r.end).includes(" ")) { cursor = r.end; return [r.start, r.end, text.slice(r.start, r.end)]; }
    let start = valid(r) && lc(text.slice(r.start, r.end)) === form ? r.start : same ? low.indexOf(form, cursor) : text.indexOf(r.form, cursor);
    if (start < 0) return null;
    const end = start + String(r.form).length; cursor = end;
    return [start, end];
  });
}

const token = (r, at) => ({ id: r.id, form: r.form, lemma: r.lemma ?? null, upos: r.upos ?? null, feats: r.feats && r.feats !== "_" ? r.feats : null, deprel: r.deprel ?? null, head: r.head ?? null,
  panini: r.panini ?? null, karaka: r.karaka ?? null, karakaVia: r.karakaVia ?? null, recased: r.recased ?? null, start: at ? at[0] : null, end: at ? at[1] : null, ...(at?.[2] ? { written: at[2] } : {}) });

// THE CHAT'S OWN LINE between "a name or a number with no language to it" and "several words English does not know" (thread.mjs): a word of two or more letters that does not start
// with a capital inside its sentence, has no digit, and the English prior has never met, counts against English; three or more of them, and more than half of the readable words, and it is not read.
async function mostlyNotEnglish(text, readable) {
  const rows = (await rowsOfFor("eng")).rowsOf(text) ?? [], pos = priorsFor("eng").posPrior;
  const letters = (w) => [...w].filter((c) => c.toLowerCase() !== c.toUpperCase()).length, digit = (w) => [...w].some((c) => c >= "0" && c <= "9");
  let unknown = 0;
  rows.forEach((r, i) => {
    const w = String(r.form), opening = i === 0 || [".", "!", "?"].includes(String(rows[i - 1].form));
    if (r.upos === "PUNCT" || letters(w) < 2 || digit(w) || (w[0] !== w[0].toLowerCase() && !opening)) return;
    const c = classifyWord(w.toLowerCase(), { posPrior: pos }); if (!(c?.found && c.total > 0)) unknown++;
  });
  return unknown >= 3 && unknown * 2 > (readable ?? 0);
}

/** the language a whole text is in, asked of the reader's own gate. Never English by default without saying so; a language with no codec, or words that are mostly not English and no language established, is a typed gap. */
async function place(text, known) {
  const opening = text.slice(0, GATE), g = await readerFor(opening, { thread: "eng", known });
  if (!g.gap) return { stem: g.language, readAs: null };
  if (g.gap.gap === "no_language" && g.gap.evidence === "detector" && !(await mostlyNotEnglish(opening, g.gap.readable))) return { stem: "eng", readAs: "The language of this text could not be established, so it is read as English, the language of this chat." };
  return { stem: null, language: g.language ?? null, gap: { gap: g.gap.gap, detail: g.gap.detail ?? null } };
}

/** one text → its sentences, each with a row for every word. `held` is the parse the conversation already keeps for this very sentence, shown as it is. */
async function read(text, { known = null, held = null } = {}) {
  if (held) return { language: held.stem, sentences: [{ text: held.text, offset: 0, language: held.stem, by: held.by, held: true, readAs: null, tokens: ((at) => held.rows.map((r, i) => token(r, at[i])))(placed(held.text, held.rows)) }] };
  const at = await place(text, known);
  if (!at.stem) return { language: at.language, gap: at.gap, sentences: [] };
  const parser = await rowsOfFor(at.stem);
  if (parser.gap || !parser.rowsOf) return { language: at.stem, gap: { gap: "no_codec", detail: parser.gap ?? null }, sentences: [] };
  const cuts = splitSentences(text, { abbreviations: abbreviationsFor(text, { priors: priorsFor(at.stem) }).set }).filter((c) => c.text.trim());
  const sentences = [];
  for (const c of cuts.slice(0, LIMITS.sentences)) {
    if (sentences.length % BREATH === BREATH - 1) await breathe();
    const rows = parser.rowsOf(c.text, { known }) ?? [], spans = placed(c.text, rows);
    sentences.push({ text: c.text, offset: c.offset, language: at.stem, by: parser.by ?? null, held: false, readAs: at.readAs, tokens: rows.map((r, i) => token(r, spans[i])) });
  }
  return { language: at.stem, sentences, ...(cuts.length > LIMITS.sentences ? { cut: cuts.length - LIMITS.sentences } : {}) };
}

const sameWord = (a, s) => (lc(a.form) === lc(s.form) ? "form" : a.lemma && s.lemma && lc(a.lemma) === lc(s.lemma) && a.upos === s.upos && CONTENT.has(a.upos) ? "lemma" : null);

/** every maximal run of words the answer and one original sentence share, in order */
function runs(a, s) {
  const out = [], len = Array.from({ length: a.length + 1 }, () => new Array(s.length + 1).fill(0));
  for (let i = a.length - 1; i >= 0; i--) for (let j = s.length - 1; j >= 0; j--) if (sameWord(a[i], s[j])) len[i][j] = len[i + 1][j + 1] + 1;
  for (let i = 0; i < a.length; i++) for (let j = 0; j < s.length; j++) if (len[i][j] && !(i && j && len[i - 1][j - 1])) out.push({ i, j, n: len[i][j] });
  return out;
}

/** writes `from` on each answer word: the longest accepted runs that hold it (at most three places). Only an original sentence that shares a word able to carry a run is compared
 *  (looked up by form and by dictionary form), so the cost grows with what the two share and not with the product of their lengths. */
async function trace(answer, sources, { strict = false } = {}) {
  const originals = [], byForm = new Map(), byLemma = new Map();
  const note = (map, key, entry) => { const a = map.get(key); if (a) a.push(entry); else map.set(key, [entry]); };
  for (const src of sources) src.sentences.forEach((other, si) => {
    const s = other.tokens.filter((t) => !unsourced(t)), n = originals.push({ key: src.key, si, s }) - 1;
    for (const t of s) { note(byForm, lc(t.form), { n, content: CONTENT.has(t.upos) }); if (t.lemma && CONTENT.has(t.upos)) note(byLemma, `${lc(t.lemma)}|${t.upos}`, n); }
  });
  let done = 0;
  for (const sentence of answer) {
    if (++done % 4 === 0) await breathe();   // one answer sentence may be compared with many originals
    const a = sentence.tokens.filter((t) => !unsourced(t)), near = new Set();
    for (const t of sentence.tokens) t.from = [];
    for (const x of a) {
      for (const e of byForm.get(lc(x.form)) ?? []) if (e.content || CONTENT.has(x.upos) || x.upos === "PUNCT" || x.upos === "SYM") near.add(e.n);
      if (x.lemma && CONTENT.has(x.upos)) for (const n of byLemma.get(`${lc(x.lemma)}|${x.upos}`) ?? []) near.add(n);
    }
    for (const n of [...near].sort((p, q) => p - q)) {
      const { key, si, s } = originals[n];
      for (const r of runs(a, s)) {
        const pairs = Array.from({ length: r.n }, (_, k) => [a[r.i + k], s[r.j + k]]);
        const content = pairs.some(([x, y]) => CONTENT.has(x.upos) || CONTENT.has(y.upos) || x.upos === "PUNCT" || x.upos === "SYM");   // only a mis-tagged word reaches here with such a tag
        if (!content || (strict && r.n < 2 && !["PROPN", "NUM"].includes(pairs[0][0].upos))) continue;
        for (const [x, y] of pairs) {
          const best = x.from[0]?.run ?? 0;
          if (r.n < best || (r.n === best && x.from.length >= 3)) continue;
          if (r.n > best) x.from = [];
          x.from.push({ source: key, sentence: si, token: y.id, run: r.n, how: sameWord(x, y), words: pairs.map(([, w]) => w.id) });
        }
      }
    }
  }
}

/** disclose({ answer, sources: [{ key, text, order? }], calc?, strict? }, { thread }) → { answer, sources, labels } */
export async function disclose(input = {}, { thread = null } = {}) {
  const answerText = String(input.answer ?? "").slice(0, LIMITS.answer);
  const cast = thread?.engine?.S?.read?.cast;
  const known = [...new Set((cast?.referents ?? []).filter((b) => b.kind === "name").map((b) => b.forms?.[0]?.[0]).filter(Boolean))];
  const asked = (Array.isArray(input.sources) ? input.sources : []).slice(0, LIMITS.sources);
  const sources = [];
  for (const s of asked) {
    const text = String(s?.text ?? "").slice(0, LIMITS.source); if (!text.trim()) continue;
    // the sentence this conversation was told (same thread, same place, same words): the parse the answer was actually made from, not a new one
    const kept = s.thread && s.thread === thread?.id && Number.isInteger(s.order) ? thread.engine.S.rowsOf.get(s.order) : null;
    const held = kept && kept.text === text ? { text, rows: kept.rows, stem: "eng", by: (await rowsOfFor("eng")).by ?? null } : null;
    sources.push({ key: String(s.key), ...(await read(text, { known, held })), truncated: String(s.text).length > LIMITS.source });
  }
  const answer = answerText.trim() ? { ...(await read(answerText, { known })), truncated: String(input.answer ?? "").length > LIMITS.answer } : { language: null, sentences: [] };
  await trace(answer.sentences, sources, { strict: !!input.strict });
  // a computed answer: the word that is the computed value is marked as the computation's, whatever else holds it
  const value = input.calc?.value;
  if (value !== undefined && value !== null) for (const s of answer.sentences) for (const t of s.tokens) if (String(t.form) === String(value)) t.computed = true;
  return { answer, sources, labels: PANINI_LABELS };
}
