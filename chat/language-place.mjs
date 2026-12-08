// language-place.mjs — WHICH LANGUAGE'S PRIOR HOLDS THESE WORDS, for a short message the language identifier could not place (2026-11-24, the owner's Spanish loop).
//
// THE FAILURE: "quien eres?" (no accent, no inverted mark) is two words English has never met. The identifier abstains on it (margin below its floor), the gate says "undetected", and the chat read
// it as its declared English: it asked "Did you mean “quien eres?” as a question?", the user answered "si", and the loop began. The refusal for words English does not know is a count of three or more
// (thread.mjs); two words slip under it. A count cannot be lowered to fit: "hmm", one unknown word and English with a new name must still be read.
//
// THE WITNESS (no word list of ours): the reader already holds a part-of-speech prior for each language the identifier is pinned to (the-fold/langid-stems.json), and the one door to them is
// the-fold/prior-source.mjs. Ask each prior whether it HAS MET the message's words. A message is placed in a language when
//   · it has at least MIN_WORDS readable words (the gate's own declared minimum: one word never places a language); given names count toward that but are not evidence (the same in every language: the gate's own rule),
//   · English does not know every one of the other words (if it does, the message is English or shares everything with a neighbour, and the gate's English witness decides),
//   · a prior holds EVERY one of them. "Every" is a definition, not a count: a prior that misses a word has not met the message. It is also what keeps English with loan words ("I like ayam goreng"), chat spelling ("wat doin":
//     Dutch holds "wat", nothing holds "doin") and novel names (set aside by the capital rule the caller applies) out of it. At least one of those words must be met EXACTLY AS TYPED (a match by folding the marks away is the
//     weakest meeting: "prob" meets Polish "prób"). A first version demanded ANCHOR_COUNT (10) exact meetings; inflected verbs ("compró" met twice in the Spanish prior) never reached it, so told Spanish sentences were not placed,
//   · that language WINS the identifier's duel against the declared one (the gate's own duel) with the margin the gate itself requires of a Latin-script answer, LATIN_MARGIN_FLOOR (measured, 11).
// Several priors holding every word (Spanish, Portuguese and Galician all hold "como estas") is not a placing: the identifier is asked again with ONLY those languages to choose from (the gate's own
// duel, widened), and when it still does not decide the message is a typed gap that names the languages whose lists hold it. Nothing is read either way.
//
// A word typed WITHOUT marks is looked up against the prior's forms with their marks folded away ("quien" meets "quién", "francais" meets "français", "anos" meets "años"): the writer may have left
// the marks off, and the prior is the writer's own language's spelling. A word typed WITH marks is looked up exactly: "è" is not "e".
import { priorJson } from "../../Zenodotus/native/the-fold/prior-source.mjs";
import { availableStems, identifyLanguage } from "../../Zenodotus/native/the-fold/langid.mjs";
import { MIN_WORDS, LATIN_MARGIN_FLOOR } from "../../Zenodotus/native/adapters/text/language-gate.mjs";
import { givenNames } from "../../Zenodotus/native/adapters/text/recase.mjs";

/** a character with two cases is a letter of a cased script (a script no prior holds was refused before this) */
const isLetter = (ch) => ch.toLowerCase() !== ch.toUpperCase();
/** the combining marks, by their code points (U+0300–U+036F), not by a pattern: "é" is "e" and a mark once decomposed */
const unmarked = (w) => { let o = ""; for (const ch of String(w).normalize("NFD")) { const c = ch.codePointAt(0); if (c < 0x300 || c > 0x36f) o += ch; } return o.normalize("NFC"); };

/** the message's READABLE WORDS, one list for every witness in the language gate (thread.mjs asks it for the count of unknowns too): words of two or more letters with no digit; a word typed with a capital in the
 *  middle of a sentence is a name's kind of word, and tells nothing about the language (it is set aside); a capital that opens a sentence is not. `rows` are the English parser's rows of the message. Lower-cased. */
export function readableWords(rows) {
  const toks = rows ?? [], out = [], stops = new Set([".", "!", "?"]);
  const letters = (w) => [...w].filter(isLetter).length, hasDigit = (w) => [...w].some((ch) => ch >= "0" && ch <= "9");
  for (let i = 0; i < toks.length; i++) {
    const w = String(toks[i].form);
    if (toks[i].upos === "PUNCT" || letters(w) < 2 || hasDigit(w)) continue;
    const opening = i === 0 || stops.has(String(toks[i - 1].form)), capital = w[0] !== w[0].toLowerCase();
    if (capital && !opening) continue;
    // a hyphenated token is several words for the question "which language holds them" (French inversion: "es-tu", "êtes-vous", "habites-tu"); the capital rule above has already spoken for the whole token
    for (const part of w.split("-")) if (letters(part) >= 2) out.push(part.toLowerCase());
  }
  return out;
}

// each prior's forms with their marks folded away, built on first need and kept (a Set per stem)
const folded = new Map();
const foldedFormsOf = (stem, prior) => { if (!folded.has(stem)) { const s = new Set(); for (const f of Object.keys(prior.forms)) s.add(unmarked(f.toLowerCase())); folded.set(stem, s); } return folded.get(stem); };
/** how often this language's prior has met the word exactly as typed */
const metCount = (w, prior) => { const c = prior.forms[w]; return c ? Object.values(c).reduce((a, n) => a + n, 0) : 0; };
/** has this language's prior met the word? exact first; a word typed without marks also meets the prior's marked spelling */
const metIn = (w, stem, prior) => metCount(w, prior) > 0 || (unmarked(w) === w && foldedFormsOf(stem, prior).has(w));

/** placeByPriors(words, text, { declared, declaredKnows }) -> null | { language: <stem>|null, candidates: [<stem>], detail }
 *  null: nothing to say (too few words, the declared language knows them all, or no prior holds every one of them); the caller reads as before.
 *  language: the one language whose prior holds every readable word (or the one the identifier picks among several); language null with candidates: several hold them and the identifier did not choose.
 *  `declared` is the stem of the language the thread is declared to be in (this chat: "eng"); no language is named in this file: the declared one is skipped as a candidate and is the duel's opponent, every other pinned
 *  language is treated alike. declaredKnows(word) is that language's prior's test (the chat's wordKnown). stems, priorOf and identify are injectable for tests. */
export function placeByPriors(words, text, { declared, declaredKnows, stems = availableStems(), priorOf = (s) => priorJson(`pos-${s}.json`), identify = identifyLanguage, minWords = MIN_WORDS, anchorCount = 1, marginFloor = LATIN_MARGIN_FLOOR, isName = (w) => !!givenNames()?.has(w) } = {}) {
  if (!Array.isArray(words) || words.length < minWords || typeof declaredKnows !== "function" || !declared) return null;
  // a given name is the same in every language and tells nothing (the gate's own rule for its English witness): it counts toward "this is a message of several words" but is not evidence for any language
  const evidence = words.filter((w) => !isName(w));
  if (!evidence.length) return null;
  const knownToDeclared = evidence.filter((w) => declaredKnows(w)).length;
  if (knownToDeclared === evidence.length) return null;
  const all = [];
  for (const stem of stems) {
    if (stem === declared) continue;
    const prior = priorOf(stem); if (!prior?.forms) continue;
    // every evidence word met, and at least one of them (one the declared language has never met) met EXACTLY AS TYPED: a marks-folded match alone is the weakest meeting ("prob" meets Polish "prób")
    if (evidence.every((w) => metIn(w, stem, prior)) && evidence.some((w) => !declaredKnows(w) && metCount(w, prior) >= anchorCount)) all.push(stem);
  }
  if (!all.length) return null;
  // THE DUEL, the gate's own (language-gate.mjs), asked of each language that holds the words: the identifier is asked again with only English and that language to choose from, and the language must WIN it. The gate
  // uses the duel the other way (English winning keeps a message English; 0 of 600+ foreign gold sentences lose to English in it, eval/chat-register/language-gate-ud.mjs); here the same contest also keeps English chat
  // shorthand that a small prior happens to hold ("Cum out", "Im busy", "Cal kr") from being named a language. A language that does not win it is not a placing, and the message is read as before.
  const won = all.filter((s) => { const d = identify(String(text ?? ""), { stems: [declared, s] }); return !!(d?.confident && d.language === s && (d.margin ?? 0) >= marginFloor); });
  if (!won.length) return null;
  const say = `${words.length} readable words (${evidence.length} not given names), ${knownToDeclared} of those known to the ${declared} prior`;
  if (won.length === 1) return { language: won[0], candidates: won, detail: `the ${won[0]} prior holds every one of the message's readable words (${say}), and the identifier, asked to choose between ${declared} and ${won[0]}, chooses ${won[0]}` };
  const d = identify(String(text ?? ""), { stems: won });
  // several languages hold every word: one is chosen only when it leads the others by the gate's own floor (a difference that makes a difference); a nearer call is the spectrum's to ask about, not the identifier's to make
  if (d?.confident && d.language && won.includes(d.language) && (d.margin ?? 0) >= marginFloor) return { language: d.language, candidates: won, detail: `the ${won.join(", ")} priors all hold every readable word (${say}); asked to choose among only those, the identifier says ${d.language} (margin ${(d.margin ?? 0).toFixed(1)})` };
  return { language: null, candidates: won, detail: `the ${won.join(", ")} priors all hold every readable word (${say}) and the identifier, asked to choose among only those, did not decide` };
}

/** THE SPECTRUM (the owner, 2026-11-24: language detection is a continuous spectrum, not a switch). For every language whose prior meets more of the message's evidence words than the declared language does, the graded evidence:
 *    coverage  the share of the evidence words that prior has met (exactly, or with the marks folded away for an unmarked word)
 *    gain      that coverage minus the declared language's own (the unit is the declared language's coverage, not a number of ours)
 *    margin    the identifier's duel between the declared language and this one, signed: positive when this language leads, in the identifier's own score units (the gate's LATIN_MARGIN_FLOOR is measured in them)
 *    share     this language's part of the positive evidence (gain times margin) among the candidates: the continuous view of "which language", summing to 1; a report, never a probability
 *  Sorted by margin. Nothing is decided here: placeByPriors decides what clears the gate's measured floor; the caller decides what to do with a lean that does not (leanOf). `only` limits the candidates (the languages a voice exists for). */
export function spectrumOf(words, text, { declared, declaredKnows, stems = availableStems(), only = null, priorOf = (s) => priorJson(`pos-${s}.json`), identify = identifyLanguage, isName = (w) => !!givenNames()?.has(w) } = {}) {
  if (!Array.isArray(words) || !words.length || typeof declaredKnows !== "function" || !declared) return [];
  const evidence = words.filter((w) => !isName(w)); if (!evidence.length) return [];
  const own = evidence.filter((w) => declaredKnows(w)).length / evidence.length, rows = [];
  for (const stem of stems) {
    if (stem === declared || (only && !only.includes(stem))) continue;
    const prior = priorOf(stem); if (!prior?.forms) continue;
    const coverage = evidence.filter((w) => metIn(w, stem, prior)).length / evidence.length; if (coverage <= own) continue;
    const d = identify(String(text ?? ""), { stems: [declared, stem] });
    const lead = d?.confident ? d.language : d?.second === declared ? stem : d?.second === stem ? declared : null;   // the identifier names the runner-up when it does not stand behind a winner
    rows.push({ stem, coverage: +coverage.toFixed(3), gain: +(coverage - own).toFixed(3), margin: lead == null ? 0 : lead === stem ? +(d.margin ?? 0).toFixed(2) : -+(d.margin ?? 0).toFixed(2) });
  }
  rows.sort((a, b) => b.margin - a.margin);
  const pos = rows.map((r) => Math.max(0, r.margin) * r.gain), total = pos.reduce((a, b) => a + b, 0);
  return rows.map((r, i) => ({ ...r, share: total ? +(pos[i] / total).toFixed(3) : 0 }));
}

/** THE NULL OF A LEAN (measured 2026-11-24, EXPLORATORY: no language labels, the messages are English chat). The duel margin of a candidate that is WRONG: NUS SMS English (2,500 of 3,018 by hash order) and CoSEM (2,500 of 11,823), 5,000 real chat
 *  messages, 1,473 of which the gate left undecided, scored against the four languages a voice exists for (spa, fra, por, ita): 366 candidate rows. Margin, signed (positive = the candidate leads English): mean -14.77, sd 22.76 (English
 *  leads nearly always, so the sd is the negative tail's), p50 -7.59, p90 2.58, p95 5.40, p97.5 7.95, p99 12.45, max 16.87. A lean is a margin ABOVE the spread of the wrong candidates, taken the way the routing mark took its bar (route-mark:
 *  the 97.5th percentile of what ordinary chat does by chance): 7.95. Below it the chat stays silent (nothing leans); between it and LATIN_BAR it ASKS; at or above LATIN_BAR with a clear lead the gate has already placed or refused. */
export const LEAN_NULL = Object.freeze({ n: 366, messages: 5000, undecided: 1473, mean: -14.77, sd: 22.76, p50: -7.59, p90: 2.58, p95: 5.4, p975: 7.95, p99: 12.45, max: 16.87, languages: Object.freeze(["spa", "fra", "por", "ita"]) });
export const LEAN_FLOOR = LEAN_NULL.p975, LATIN_BAR = LATIN_MARGIN_FLOOR;
/** leanOf(spectrum) -> null | { stem, margin, coverage, gain, share, separated, rivals }: the leading candidate when its margin clears the null of a lean. `separated`: it clears the gate's own floor AND leads the next candidate by that floor
 *  (a difference that makes a difference); a lean that is not separated is one to ASK about. */
export function leanOf(spectrum, { floor = LEAN_FLOOR, bar = LATIN_BAR } = {}) {
  const top = spectrum?.[0]; if (!top || top.margin < floor) return null;
  const second = spectrum[1], separated = top.margin >= bar && (!second || top.margin - second.margin >= bar);
  return { ...top, separated, rivals: spectrum.slice(1).filter((r) => r.margin >= floor).map((r) => r.stem) };
}
