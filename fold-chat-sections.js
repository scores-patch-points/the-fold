// fold-chat-sections.js — an essay's paragraphs, written by a small local model from the sources' own sentences, a few at a time.
//
//   PLAN     the sentences stay in the order their source wrote them, so each group a paragraph is made from already hangs together.
//            Headings are the source's own. The model plans nothing.
//   NOTE     one call = a handful of sentences and one plain line asking for a paragraph. Nothing else rides along, so the prompt is the
//            same size for the first paragraph and the hundredth. The note passes Gary's door (fold-chat-gary.js) like any other call.
//   REFEREE  each sentence the model writes must survive the falsifier (fold-chat-falsify-answer.js) against the sentences it was handed,
//            bring no content word of its own, and no linking word (“as”, “because”) the handed sentences lack. What fails is cut.
//   SET      a source sentence no surviving sentence carries is set down in the source's own words, marked quoted, at its place.
//            So nothing handed over is lost, and nothing the referee refused is shown.
//
// What the referee does NOT catch: a swap of who did what to whom that keeps the same words (3 of 6 planted swaps passed, 2026-12-08,
// developer-written, one run); two figures exchanged (“28 to 9” / “9 to 28”); a dropped “alleged” or “some” when nothing else
// changes. Telling those apart is the reader's job (khora's roles), and the reader needs priors this module does not
// ship: a typed gap, named in the essay's own note, never silently covered.
//
// English only: the function-word list, the stemmer and the linking words are English, and nothing was measured on another language.
// There a new word is still refused, but the source's own words in another order pass.
// Pure; no DOM, no network. The model call is injected.
import { falsifyAnswer } from "./fold-chat-falsify-answer.js";
import { stemOf } from "./fold-chat-ground.js";
import { FUNCTION_WORDS } from "./fold-chat-function-words.js";
import { cutText } from "./fold-chat-cut.js";
import { door } from "./fold-chat-gary.js";
import { SUBORDINATING_CONJUNCTIONS, CLAUSE_OPENERS, CLAUSE_COORDINATORS } from "./vendor/khora/native/adapters/text/priors.js";

const GLUE = new Set(FUNCTION_WORDS.en || []);
const isWordChar = (c) => c.toLowerCase() !== c.toUpperCase() || (c >= "0" && c <= "9");
const bare = (w) => { let a = 0, b = w.length; while (a < b && !isWordChar(w[a])) a++; while (b > a && !isWordChar(w[b - 1])) b--; return w.slice(a, b); };
/** The words of a text as it is spoken: edge punctuation off, hyphen compounds opened, lower case. */
export const wordList = (t) => String(t ?? "").split("\n").join(" ").split("-").join(" ").split(" ").map(bare).filter(Boolean).map((w) => w.toLowerCase());
/** The words that carry content, stemmed. */
export const contentOf = (t) => wordList(t).filter((w) => !GLUE.has(w)).map((w) => stemOf(w));

/** A source sentence counts as carried when MORE THAN HALF of its content words are in the sentences kept. Typed in, not measured. */
export const CARRIED = 0.5;
export const shareOf = (fact, have) => { const f = [...new Set(contentOf(fact))]; return f.length ? f.filter((x) => have.has(x)).length / f.length : 1; };

/** How the handful is handed over. Every line is information or a plain request: no prohibition, none of the app's own nouns (Gary). */
export const ASKS = Object.freeze({
  tell: "Tell this as one paragraph, in the same order, with the same names and numbers.",
  join: "Join these sentences into one paragraph.",
  own: "Say all of this again as one paragraph in your own words, with the same names and numbers.",
  flow: "Make these sentences flow as a single paragraph.",
  reader: "A reader wants this as one clear paragraph.",
  please: "Please join these sentences into one paragraph.",
});
// Reached by evolving the wording on gemma2:2b (2026-12-08, exploratory, one run). On a topic the evolution never saw, 4 of 12 handed
// sentences ended up in the model's own words past the referee, against 1.3 of 12 for "say it again in your own words" (3 seeds).
export const DEFAULT_VARIANT = Object.freeze({ ask: ASKS.please, group: 4, lead: true, lines: true, anchor: false });

/** The one message a paragraph is asked with. */
export function noteFor(group, { topic = "", variant = DEFAULT_VARIANT, before = "" } = {}) {
  const parts = [];
  if (variant.lead && topic) parts.push(`This is about ${topic}.`);
  if (variant.anchor && before) parts.push(`The paragraph before ends: ${before}`);
  parts.push(group.join(variant.lines ? "\n" : " "));
  return `${parts.join("\n")}\n\n${variant.ask}`;
}

// A linking word the handed sentences do not have claims a relation between them ("…, as he died" where the source wrote two
// sentences). khora's received classes; the relative words only point back and "and" only lists, so they pass. "as" and "despite" are
// TYPED IN: the received list lacks them, and the part-of-speech prior reads both as linking.
const POINTING = new Set(["that", "which", "who", "whom", "whose", "to", "how", "and"]);
export const LINKS = new Set([...SUBORDINATING_CONJUNCTIONS, ...CLAUSE_OPENERS, ...CLAUSE_COORDINATORS, "as", "despite"].filter((w) => !POINTING.has(w)));

/** One written sentence against the sentences it was written from. */
export function referee(sentence, group, { topic = "" } = {}) {
  const given = new Set(wordList(group.join(" ")));
  const link = wordList(sentence).find((w) => LINKS.has(w) && !given.has(w));
  if (link) return { ok: false, why: `claims a link of its own (“${link}”)` };
  const have = new Set(contentOf(`${group.join(" ")} ${topic}`));
  const added = contentOf(sentence).filter((x) => !have.has(x));
  if (added.length) return { ok: false, why: `adds “${added[0]}”` };
  const claim = falsifyAnswer([sentence], [{ text: group.join(" "), ref: "handed" }]).claims[0];
  if (claim.verdict !== "held" && claim.verdict !== "corroborated") return { ok: false, why: claim.verdict === "contested" ? "contradicts what it was handed" : "not stated by what it was handed" };
  return { ok: true };
}

const copyOf = (sentence, group) => { const s = wordList(sentence).join(" "); return group.some((f) => wordList(f).join(" ").includes(s)); };

/**
 * settle(reply, group, { topic }) → { lines: [{ text, from: [i], quoted }], cut: [{ text, why }] }
 * The reply's surviving sentences, plus every handed sentence they do not carry, in the order of the handed sentences.
 */
export function settle(reply, group, { topic = "" } = {}) {
  const factWords = group.map((f) => new Set(contentOf(f)));
  const kept = [], cut = [], have = new Set();
  const subject = new Set(contentOf(topic));
  for (const text of cutText(String(reply ?? "").split("\n").join(" ")).map((s) => s.trim()).filter(Boolean)) {
    const mine = contentOf(text);
    if (!mine.length) continue;
    // the note's own opening line ("This is about …") said back is not a sentence of the essay
    if (mine.every((x) => subject.has(x))) { cut.push({ text, why: "says nothing beyond the subject" }); continue; }
    const v = referee(text, group, { topic });
    if (!v.ok) { cut.push({ text, why: v.why }); continue; }
    if (mine.every((x) => have.has(x))) { cut.push({ text, why: "says again what is already said" }); continue; }
    const overlap = factWords.map((set) => mine.filter((x) => set.has(x)).length);
    const home = overlap.indexOf(Math.max(...overlap));
    for (const x of mine) have.add(x);
    kept.push({ text, at: home, quoted: copyOf(text, group) });
  }
  // A handed sentence the kept ones do not carry goes in as written. A kept sentence about that same one would then say it twice, so
  // it goes too; dropping it can uncover another, so repeat until nothing moves.
  let own = kept, missing = [];
  for (;;) {
    const carried = new Set(own.flatMap((k) => contentOf(k.text)));
    missing = group.map((f, i) => i).filter((i) => !(shareOf(group[i], carried) > CARRIED));
    const next = own.filter((k) => !missing.includes(k.at));
    if (next.length === own.length) break;
    own = next;
  }
  for (const k of kept) if (!own.includes(k)) cut.push({ text: k.text, why: "carries too little of its sentence, so the source's words stand" });
  const lines = [...own, ...missing.map((i) => ({ text: group[i], at: i, quoted: true }))].sort((a, b) => a.at - b.at);
  return {
    lines: lines.map((l) => {
      const mine = new Set(contentOf(l.text));
      return { text: l.text, from: group.map((_, i) => i).filter((i) => i === l.at || shareOf(group[i], mine) > CARRIED), quoted: l.quoted };
    }),
    cut,
  };
}

/** One paragraph: ask once, settle. A model that fails leaves the sources' own words, never a gap. */
export async function writeParagraph(group, { topic = "", variant = DEFAULT_VARIANT, before = "", complete, signal = null, model = null } = {}) {
  const maxTokens = Math.min(600, 60 + group.join(" ").length / 2);
  const handed = door.hand([{ role: "user", content: noteFor(group, { topic, variant, before }) }], { model, maxTokens, material: group.length, kind: "paragraph", record: false });
  if (handed.refused.length) return { ...settle("", group, { topic }), refused: handed.refused.map((f) => f.rule), promptChars: 0 };
  let reply = "", failed = null;
  try { reply = await complete(handed.messages, { maxTokens: Math.round(maxTokens), signal }); }
  catch (e) { if (signal?.aborted) throw e; failed = String(e?.message || e); }
  return { ...settle(reply, group, { topic }), failed, promptChars: handed.messages[0].content.length };
}

/** Consecutive sentences, `size` at a time; a lone last sentence joins the group before it. */
export function groupsOf(list, size) {
  const out = [];
  for (let i = 0; i < list.length; i += size) out.push(list.slice(i, i + size));
  if (out.length > 1 && out.at(-1).length === 1) out.at(-2).push(...out.pop());
  return out;
}
