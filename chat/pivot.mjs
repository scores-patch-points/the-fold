// pivot.mjs — OMNILINGUAL (the owner, 2026-12-08: "we must be omnilingual and if math.js is english-based then we need to translate for it"). Some of what the
// chat works with is English only (math.js, the arithmetic reader, WordNet, the declared word lists that sort a message). A message in another language is
// rendered into English FOR THOSE TOOLS ONLY: it decides what to do and what to compute, and nothing in it is ever said as what you wrote. The rendering is
// refused if a number was lost or invented or a name in Latin letters did not survive. Replies are given in your language; sources are your language's own.
//   TYPED GAP: a rendering can pass these checks and still mistake the meaning; names in other scripts cannot be compared and are not checked.
import { chat, modelName } from "./models.mjs";

const digits = (t) => (String(t).normalize("NFKC").match(/\p{Nd}+/gu) ?? []).map((d) => [...d].map((c) => c.codePointAt(0) % 16).join(""));   // regex-ok: numerals; every script's digit block starts at a multiple of 16
const latin = (w) => /^\p{Script=Latin}+$/u.test(w);   // regex-ok: which script a name is written in

/** checkPivot(original, english, rows of the original) -> why it may not be used, or null */
export function checkPivot(original, english, rows = []) {
  const had = digits(original), got = digits(english);
  if (had.some((d) => !got.includes(d))) return "a number was lost";
  const numberWords = rows.filter((r) => r.upos === "NUM" && !digits(r.form).length).length;
  if (got.filter((d) => !had.includes(d)).length > numberWords) return "a number appeared";
  // names can be translated ("España", "Spain"), so what is asked is that a name is still there: one of them, or some capitalised word after the first
  const names = rows.filter((r) => r.upos === "PROPN" && latin(r.form) && r.form.length > 2).map((r) => r.form.toLowerCase());
  const said = english.toLowerCase();
  const capital = english.split(" ").slice(1).some((w) => w && w[0] !== w[0].toLowerCase());
  if (names.length && !capital && !names.some((n) => said.includes(n.slice(0, 4)))) return "no name survived";
  return null;
}

/** pivot(text, rows of it) -> { ok, text } | { ok: false, why } : the message in English, for the tools that only read English */
export async function pivot(text, rows = [], { generate = chat } = {}) {
  if (!modelName()) return { ok: false, why: "no model to render it with" };
  let english;
  try {
    const out = await generate([{ role: "user", content: `Translate this message into English. Keep names, numbers and quoted words exactly. Do not answer it.\n\n${text}` }],
      { temperature: 0, maxTokens: 200, seed: 1, timeout: 30_000, format: { type: "object", properties: { english: { type: "string" } }, required: ["english"] } });
    english = String(JSON.parse(out).english ?? "").trim();
  } catch (e) { return { ok: false, why: String(e?.message ?? e).slice(0, 80) }; }
  if (!english) return { ok: false, why: "nothing came back" };
  const why = checkPivot(text, english, rows);
  return why ? { ok: false, why } : { ok: true, text: english };
}

/** the code a language's own Wikipedia goes by, from the reader's three-letter stem */
export const wikiCode = (stem) => { try { return new Intl.Locale(stem === "cmn-hans" ? "zh" : stem).language; } catch { return "en"; } };
