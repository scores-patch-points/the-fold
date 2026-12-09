// chat/script-world.mjs — "WRITE IT IN ANOTHER SCRIPT", ASKED IN ANY LANGUAGE THE READER HOLDS. The script's name is CLDR's in the asker's language; the characters are sanscript's tables.
// Nothing about a language is written here. The text to write is, in order: what is quoted; else a word in a script other than the sentence's own; else the verb's object; else the one word
// this language's word counts have never met. A request is a question, or opens with its verb. Anything else content in the sentence and it is silent.
import { writeScript, SANSCRIPT } from "./script-ask.mjs";
import { priorJson } from "../../Zenodotus/native/the-fold/prior-source.mjs";

const CONTENT = new Set(["NOUN", "PROPN", "NUM", "VERB", "ADJ", "X"]);
const SCRIPTS = Object.freeze([["devanagari", "Deva"], ["iast", "Latn"]]);
const low = (s) => String(s ?? "").toLocaleLowerCase().normalize("NFC");
const devanagari = (ch) => { const c = ch.codePointAt(0); return c >= 0x0900 && c <= 0x097f && c !== 0x0964 && c !== 0x0965; };
const latin = (ch) => ch.toLowerCase() !== ch.toUpperCase() && ch.codePointAt(0) < 0x2000;
const scriptOf = (word) => ([...word].some(devanagari) ? "devanagari" : [...word].every((c) => latin(c) || !/\p{L}/u.test(c)) && [...word].some(latin) ? "latin" : "other");   // regex-ok: the Unicode letter class, not language

/** the script the sentence asks for: its CLDR name in this language, or the names that are the same everywhere */
export function targetOf(rows, locale) {
  const names = new Intl.DisplayNames(locale, { type: "script" });
  const known = new Map([["devanagari", "devanagari"], ["devanāgarī", "devanagari"], ["देवनागरी", "devanagari"], ["iast", "iast"]]);
  for (const [scheme, code] of SCRIPTS) { const n = low(names.of(code)); for (const w of [n, n.split(" ").at(-1)]) if (w) known.set(w, scheme); }
  for (let i = rows.length - 1; i >= 0; i--) { const hit = known.get(low(rows[i].form)) ?? known.get(low(rows[i].lemma)); if (hit) return { row: rows[i], scheme: hit }; }
  return null;
}

/** readScriptIn(rows, { stem }) → null | { ok, kind, text, cite } | { ok: false, gap, text } */
export function readScriptIn(rows, { stem }) {
  const all = (rows ?? []).filter((r) => r.upos !== "PUNCT");
  if (!all.length) return null;
  const target = targetOf(all, Intl.getCanonicalLocales(stem)[0]);
  if (!target) return null;
  const asks = (rows ?? []).some((r) => String(r.feats ?? "").includes("PronType=Int") || ["?", "？", "؟"].includes(r.form)) || all[0].upos === "VERB";
  if (!asks) return null;
  const counts = priorJson(`pos-${stem}.json`)?.forms ?? {};
  const others = all.filter((r) => r !== target.row);
  const opens = (rows ?? []).findIndex((r) => ["\"", "“", "«", "「", "'", "‘"].includes(r.form));
  const quoted = opens >= 0 ? (rows ?? []).slice(opens + 1).filter((r, i, rest) => i < rest.findIndex((x) => ["\"", "”", "»", "」", "'", "’"].includes(x.form))) : [];
  const own = scriptOf(others.map((r) => r.form).join("")) , foreign = others.filter((r) => scriptOf(r.form) !== "other" && scriptOf(r.form) !== own && !(own === "other" && scriptOf(r.form) === "latin" && target.scheme === "iast"));
  const object = others.filter((r) => String(r.deprel).split(":")[0] === "obj" && r.upos !== "PRON");
  const unmet = others.filter((r) => CONTENT.has(r.upos) && !counts[r.form] && !counts[low(r.form)]);
  const text = quoted.length ? quoted : foreign.length ? foreign : object.length === 1 ? object : unmet.length === 1 ? unmet : [];
  if (!text.length) return null;
  // the only other content words a request may hold: the verb that asks for it, and the word for "script"
  const rest = others.filter((r) => !text.includes(r) && CONTENT.has(r.upos) && !String(r.feats ?? "").includes("PronType=Int") && !((counts[r.form] ?? counts[low(r.form)])?.AUX > 0));
  if (rest.filter((r) => r.upos === "VERB").length > 1 || rest.some((r) => r.upos !== "VERB")) return null;
  // the writer's notes are English; in another language the converted text is the whole reply, and a refusal is a silence
  const got = writeScript(text.map((r) => r.form).join(" "), target.scheme);
  return got.ok ? { ...got, text: got.cite.quote.slice(got.cite.quote.indexOf("→") + 1).trim() } : null;
}
export { SANSCRIPT };
