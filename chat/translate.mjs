// native/chat/translate.mjs — SAYING A REPLY IN THE PERSON'S LANGUAGE, and the Translate button (the owner, 2026-12-07: "we should reply in the
// language the system thinks the user is talking in, and if we swap, there should be an affordance to translate").
//
// The wording is the small model's, on this computer; nothing leaves it. The model words, a check decides (nobs/RULE.md): a translation is used
// only if every quotation came through untouched, every number is still there and no new one appeared, and the text is not still the original.
// A translation that fails is not shown: the caller keeps the original words and says so. The original is always kept beside it in the log.
//
// A WORD OF THE ENGLISH LEFT INSIDE IS UNTRANSLATED TOO (found 2026-12-08: "I've noted that." came back as "He noted that." for Spanish and was shown): an
// English word of four letters or more, found inside a word the target language's own prior has never met, refuses the translation.
// TYPED GAP: nothing here proves the MEANING survived. The check catches changed quotes, numbers and untranslated text, not a wrong sentence; with no prior
// for the target language, a word left in English is not seen.
import { modelName, serviceUrl } from "./models.mjs";
let readers = null;
const priors = () => (readers ??= Promise.all([import("../../Zenodotus/native/the-fold/read-core.mjs"), import("../../Zenodotus/native/adapters/text/wordclass.js")]).catch(() => null));
const wordsOf = (t) => [...new Intl.Segmenter(undefined, { granularity: "word" }).segment(String(t))].filter((x) => x.isWordLike).map((x) => x.segment.toLowerCase());
/** leftInEnglish(answer, english, to) -> the first word of the answer that still holds an English word and that the target language has not met, or null */
export async function leftInEnglish(answer, english, to) {
  const r = await priors(); if (!r || to === "eng") return null;
  const met = (lang) => { let p = null; try { p = r[0].priorsFor(lang)?.posPrior; } catch { p = null; } return p ? (w) => (r[1].classifyWord(w, { posPrior: p })?.total ?? 0) > 0 : null; };
  const theirs = met(to), ours = met("eng"); if (!theirs || !ours) return null;
  const source = [...new Set(wordsOf(english))].filter((w) => w.length >= 4 && ours(w));   // a name the English prior never met is carried over as it is
  return wordsOf(answer).find((w) => !theirs(w) && source.some((s) => w.includes(s))) ?? null;
}
const MODEL = () => process.env.FOLD_TRANSLATOR || modelName();
const URL_ = serviceUrl;
// the gate's stems that are not language tags a person's tools know
const TAG = Object.freeze({ "cmn-hans": "zh-Hans", cmn: "zh", yue: "yue", pes: "fa" });
export const languageName = (stem) => { try { return new Intl.DisplayNames(["en"], { type: "language" }).of(TAG[stem] ?? stem) ?? stem; } catch { return stem; } };

// a quotation is a span between a pair of quotation marks; it is the person's or a source's own words and is never reworded
const QUOTE = /(“[^”]*”|«[^»]*»|„[^“”]*[“”]|「[^」]*」|"[^"\n]*")/g;   // regex-ok: quotation marks are punctuation, not language
const digits = (t) => (String(t).normalize("NFKC").match(/\p{Nd}+/gu) ?? []).map((d) => [...d].map((c) => c.codePointAt(0) % 16).join("")).sort();   // regex-ok: numerals; every script's digit block starts at a multiple of 16

// `keepQuotes`: a reply worded by the chat keeps every quotation as it was said; a translation the person ASKS for translates them too
export async function translate(text, to, { signal = AbortSignal.timeout(60_000), keepQuotes = true } = {}) {
  const model = MODEL(); if (!model) return { ok: false, why: "no small model is set up to translate" };
  const kept = [], bare = keepQuotes ? String(text).replace(QUOTE, (q) => { kept.push(q); return `[[${kept.length}]]`; }) : String(text);
  if (!bare.replace(/\[\[\d+\]\]/g, "").trim()) return { ok: true, text: String(text), by: null };   // regex-ok: our own placeholder; nothing but quotation to say
  const prompt = `Translate into ${languageName(to)}.${kept.length ? " Keep every mark like [[1]] exactly as it is." : ""} Answer with the translation only.\n\n${bare}`;
  let out;
  try {
    const r = await fetch(`${URL_()}/api/chat`, { method: "POST", signal, body: JSON.stringify({ model, stream: false, messages: [{ role: "user", content: prompt }], options: { temperature: 0, num_predict: 400 } }) });
    const j = await r.json(); if (j.error) return { ok: false, why: String(j.error).slice(0, 120) };
    out = String(j.message?.content ?? "").trim();
  } catch (e) { return { ok: false, why: `the small model did not answer: ${String(e?.message ?? e).slice(0, 80)}` }; }
  if (!out) return { ok: false, why: "the model said nothing" };
  if ((out.split("[[").length - 1) !== kept.length) return { ok: false, why: "a mark appeared or went missing" };
  for (let i = 1; i <= kept.length; i++) if (out.split(`[[${i}]]`).length !== 2) return { ok: false, why: "a quotation did not come through" };
  const plain = out.replace(/\[\[\d+\]\]/g, ""), was = bare.replace(/\[\[\d+\]\]/g, "");   // regex-ok: our own placeholder
  if (digits(plain).join(",") !== digits(was).join(",")) return { ok: false, why: "a number changed" };
  if (plain.trim() === was.trim() && was.trim().split(" ").length > 2) return { ok: false, why: "it came back untranslated" };
  const left = await leftInEnglish(plain, was, to); if (left) return { ok: false, why: `a word came back untranslated ("${left}")` };
  return { ok: true, text: out.replace(/\[\[(\d+)\]\]/g, (_, i) => kept[Number(i) - 1]), by: model };   // regex-ok: our own placeholder
}
