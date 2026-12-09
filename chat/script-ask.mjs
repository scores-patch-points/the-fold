// chat/script-ask.mjs — WRITING A WORD IN ANOTHER SCRIPT ("write dharma in Devanagari"), by sanscript's character tables. Characters are mapped, nothing is translated and nothing is guessed.
//
// Like the math organ: the library is the engine, looked for in $SANSCRIPT_DIR, then this repo's packages, then the khora checkout's; without it the organ is off and says why.
// Read from the reader's rows, and only when EVERY content word is the request (a verb of writing, the text, the script). The one language-free fact it declares is which script
// names are not also language names: "in Tamil" asks for a translation, "in Tamil script" for these tables.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const places = () => [process.env.SANSCRIPT_DIR, path.join(HERE, "..", "node_modules", "@indic-transliteration", "sanscript"), path.join(HERE, "..", "..", "khora", "node_modules", "@indic-transliteration", "sanscript")].filter(Boolean);
const loaded = await (async () => {
  for (const dir of places()) {
    try { const version = JSON.parse(fs.readFileSync(path.join(dir, "package.json"), "utf8")).version, m = await import(pathToFileURL(path.join(dir, "sanscript.js")).href); return { engine: m.default ?? m, version }; } catch { /* the next place */ }
  }
  return null;
})();
export const SANSCRIPT = Object.freeze(loaded ? { on: true, version: loaded.version } : { on: false, why: "sanscript is not installed (npm install in the-fold, or set SANSCRIPT_DIR)" });

// script names that name no language: asked for by name alone
const SCRIPT_ONLY = new Map([["devanagari", "devanagari"], ["devanāgarī", "devanagari"], ["iast", "iast"], ["itrans", "itrans"], ["harvard-kyoto", "hk"], ["slp1", "slp1"], ["grantha", "grantha"], ["sharada", "sharada"], ["siddham", "siddham"], ["brahmi", "brahmi"], ["gurmukhi", "gurmukhi"]]);
const ROMAN = new Set(["iast", "itrans", "hk", "slp1"]);
const VERBS = new Set(["write", "transliterate", "spell", "convert", "put", "render", "type", "show"]);
const SCRIPT_WORDS = new Set(["script", "letters", "alphabet"]);
const SKIP = new Set(["the", "word", "term", "phrase", "a", "an"]);
const POINTERS = new Set(["my", "your", "his", "her", "their", "our", "it", "this", "that", "name"]);
const CONTENT = new Set(["NOUN", "PROPN", "NUM", "VERB", "ADJ"]);
// who may be spoken of in a request to write something: the asker, the chat, and a pointer to the text. "Who writes in Devanagari?" asks about someone.
const PARTIES = new Set(["you", "u", "i", "me", "we", "it", "this", "that", "my", "your", "our"]);
const MODALS = new Set(["can", "could", "would", "will"]);
const POLITE = new Set(["please", "pls", "kindly"]);

/** a request, not a report: it opens with the verb of writing, "how" or a modal, or asks politely, or puts the modal to "you" */
function requested(all) {
  const first = all.find((r) => r.upos !== "INTJ" && r.upos !== "PUNCT" && !POLITE.has(form(r)));
  if (!first) return false;
  if (VERBS.has(low(first)) || first.form.toLowerCase() === "how" || MODALS.has(form(first))) return true;
  return all.some((r, i) => POLITE.has(form(r)) || (form(r) === "you" && (MODALS.has(form(all[i - 1] ?? { form: "" })) || MODALS.has(form(all[i + 1] ?? { form: "" })))));
}

const form = (r) => String(r.form).toLowerCase();
const low = (r) => String(r.lemma || r.form).toLowerCase();
const inDevanagari = (ch) => { const c = ch.codePointAt(0); return c >= 0x0900 && c <= 0x097f && c !== 0x0964 && c !== 0x0965; };
const isLetter = (ch) => ch.toLowerCase() !== ch.toUpperCase() || inDevanagari(ch);
const wordish = (r) => [...String(r.form)].some(isLetter);

/** writeScript(text, to) → the text in the script asked for, by sanscript's character tables */
export function writeScript(given, to) {
  if (!loaded) return { ok: false, kind: "script", gap: "organ_off", text: `I can't write in other scripts here: ${SANSCRIPT.why}.` };
  const text = String(given).normalize("NFC"), letters = [...text].filter(isLetter);
  const from = letters.every(inDevanagari) ? "devanagari" : letters.every((c) => !inDevanagari(c) && c.codePointAt(0) < 0x2000) ? "iast" : null;
  if (!from) return { ok: false, kind: "script", gap: "unknown_source_script", text: "I can read Devanagari or Latin letters; that mixes them or is another script." };
  if (from === to || (from === "iast" && ROMAN.has(to))) return { ok: false, kind: "script", gap: "nothing_to_convert", text: `“${text}” is already in Latin letters.` };
  const out = loaded.engine.t(text, from, to);
  const plain = from === "iast" && [...text].every((c) => c.codePointAt(0) < 128);
  const read = from === "iast" ? ` (reading “${text}” as IAST${plain ? "; if a sound needs a dot or a long mark, type it, as in kṛṣṇa" : ""})` : "";
  return { ok: true, kind: "script", text: `${out}${read}.`, cite: { label: `sanscript ${loaded.version}`, quote: `${text} → ${out}` } };
}

/** what this parser recognises in the rows, whether or not it can answer: { found, accounts: [row ids] } */
export function scriptParts(rows) {
  const all = Array.isArray(rows) ? rows : [];
  const verbs = all.filter((r) => VERBS.has(low(r))), scripts = all.filter((r) => SCRIPT_ONLY.has(form(r))), native = all.filter((r) => [...String(r.form)].some(inDevanagari));
  if (!scripts.length && !native.length) return { found: null, accounts: [] };
  return { found: { ...(scripts.length ? { script: scripts.map(form) } : {}), ...(native.length ? { devanagari: native.map((r) => r.form) } : {}), ...(verbs.length ? { verb: verbs.map(low) } : {}) },
    accounts: [...verbs, ...scripts, ...native, ...all.filter((r) => SCRIPT_WORDS.has(form(r)))].map((r) => r.id) };
}

/** readScript(rows) → null (not asked) | { ok: true, kind, text, cite } | { ok: false, kind, gap, text } */
export function readScript(rows) {
  const all = Array.isArray(rows) ? rows : [];
  const verbAt = all.findIndex((r) => VERBS.has(low(r)));
  if (verbAt < 0 || !requested(all) || all.some((r) => r.upos === "PRON" && !PARTIES.has(form(r)))) return null;
  // the script asked for: the LAST "in / into / to <script>"
  let at = -1, to = null, used = [];
  for (let i = all.length - 2; i > verbAt && to === null; i--) {
    if (!["in", "into", "to"].includes(form(all[i]))) continue;
    const next = all[i + 1], after = all[i + 2], scriptWord = after && SCRIPT_WORDS.has(form(after));
    const known = SCRIPT_ONLY.get(form(next)) ?? (scriptWord && loaded?.engine.schemes?.[form(next)] ? form(next) : null);
    if (known) { at = i; to = known; used = [next.id, ...(scriptWord ? [after.id] : [])]; }
  }
  if (to === null) return null;
  // "the Sanskrit word vṛkṣa": what comes after "word" is the text, and what leads up to it only says what it is
  const between = all.slice(verbAt + 1, at), named = between.findLastIndex((r) => ["word", "term", "phrase"].includes(form(r)));
  const given = named >= 0 && named < between.length - 1 ? between.slice(named + 1) : between, lead = named >= 0 && named < between.length - 1 ? between.slice(0, named + 1) : [];
  const span = given.filter((r) => wordish(r) && !SKIP.has(form(r)) && form(r) !== "you" && form(r) !== "me");
  const rest = all.filter((r, i) => i !== verbAt && !used.includes(r.id) && !span.includes(r) && !lead.includes(r));
  if (rest.some((r) => CONTENT.has(r.upos) && wordish(r) && !SCRIPT_WORDS.has(form(r)) && !SKIP.has(form(r)))) return null;
  if (!span.length) return null;
  // "the word of the day" names a word without giving it
  if (span.some((r) => POINTERS.has(form(r)) || r.upos === "ADP")) return { ok: false, kind: "script", gap: "which_text", text: "Which word? Put it in quotes and I'll write it out." };
  return writeScript(span.map((r) => r.form).join(" "), to);
}
