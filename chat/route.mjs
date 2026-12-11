// chat/route.mjs — WHAT A QUESTION DEMANDS OF ITS SOURCE, read from the reader's marks alone: no model, no network, no clock but the one handed in. Microseconds, so it runs on every message.
//
// THE FAILURE (2026-12-09): "when is larry ellison testifying?" went to Wikipedia's article openings. An encyclopedia states what happened, not what is scheduled, so no sentence of it could answer; before
// that, two model calls named "Testimony" and its four articles took the places of the pages the NAME leads to (source-answer.mjs); a minute and a half later: "I found no sentence that answers that."
//
// THE RULE: the question's own marks say what its answer must be like. A TIME asked of an event that is under way or still to come ("is testifying", "will testify") has an answer only a source
// DATED FROM TODAY ON can give. So the demand travels with the question to wherever a source is read, and a sentence meets it only if it STATES a date (a year said) that is not before today.
// A source that cannot show one says so at once, as a typed gap; nothing here lists a word of any topic, and no model is asked first.
//
// WHAT IS NOT A DEMAND, each left to the chat as it was: a past event ("when did she testify", "when was he born": the reader marks Tense=Past on the verb or its helper), a time asked of a noun
// ("when is Easter": a rule an article can state), a habit ("when do cicadas emerge": a simple present with no `be` or `will`). DECLARED, English: the interrogative adverb that asks a time, and the
// future modal. A language with no codec never reaches here (the thread asks the language first).
// BELIEF AS AN INPUT (found 2026-12-09: "no in front of congress i mean", said while "when is larry ellison testifying?" was still open, was answered "What did you mean?"). What the chat takes the conversation
// to be about at the cursor (where.mjs: the turn just before, and whether it was left open with a gap) is handed to the route with the message's marks. A correction that only ADDS words (the opening "no" and the
// speaker's own "I mean" taken away, nothing with a verb of its own left) to a question the chat could not answer REFINES that question: it goes to it, not to "what did you mean".
//   TYPED GAP: "is going to testify" (the reader roots it on "going"), a passive progressive ("is being voted on": the participle carries Tense=Past), and a sentence stating two dates (the first is read).
//   Doors that fetch LIVE data (a schedule, a feed) are none yet; one added later declares that it meets the demand and is tried first.
import { dateStated } from "./when-ask.mjs";

const feats = (r) => { const o = {}; for (const kv of String(r?.feats ?? "").split("|")) { const i = kv.indexOf("="); if (i > 0) o[kv.slice(0, i)] = kv.slice(i + 1); } return o; };
const lem = (r) => String(r?.lemma ?? r?.form ?? "").toLowerCase();
const helper = (r) => r.upos === "AUX" || String(r.deprel).split(":")[0] === "aux";
const TIME_ASKERS = new Set(["when"]);          // DECLARED, English
const FUTURE_MODALS = new Set(["will", "shall"]);   // DECLARED, English

/** the marks of a time asked of an event not yet over → { via, asked, verb } or null */
export function aheadOf(rows) {
  const ws = Array.isArray(rows) ? rows : [];
  const root = ws.find((r) => r.head === 0 && r.upos === "VERB"); if (!root) return null;
  const kids = ws.filter((r) => r.head === root.id);
  const asked = kids.find((r) => r.upos === "ADV" && feats(r).PronType === "Int" && TIME_ASKERS.has(lem(r)) && String(r.deprel).split(":")[0] === "advmod"); if (!asked) return null;
  const helpers = kids.filter(helper);
  if ([root, ...helpers].some((r) => feats(r).Tense === "Past")) return null;
  const progressive = ["Part", "Ger"].includes(feats(root).VerbForm) && helpers.some((r) => lem(r) === "be" && feats(r).Tense === "Pres");
  const future = helpers.some((r) => FUTURE_MODALS.has(lem(r)));
  return progressive || future ? { via: progressive ? "progressive" : "future", asked: asked.id, verb: root.id } : null;
}

const META_VERBS = new Set(["mean"]);   // DECLARED, English: the verb by which a speaker says what they meant ("no, I meant X", "no, X, I mean")
const opens = (r) => r.upos === "INTJ" && feats(r).Polarity === "Neg";   // the reader's mark of an opening "no" (acts.mjs: correction_mark)

/** the words a correction ADDS, as rows in their order, or null: the opening "no", the punctuation and the speaker's own "I mean" are taken away; what is left must have no verb of its own (a clause is a statement, not an addition) */
export function additionOf(rows) {
  const ws = Array.isArray(rows) ? rows : [], first = ws.find((r) => r.upos !== "PUNCT"); if (!first || !opens(first)) return null;
  const frame = new Set();   // the speaker's own "I mean", wherever the reader hangs it (the root, a parenthetical, a relative clause on the noun it follows)
  for (const v of ws) if (v.upos === "VERB" && META_VERBS.has(lem(v))) { const who = ws.find((r) => r.head === v.id && String(r.deprel).split(":")[0] === "nsubj" && feats(r).Person === "1"); if (who) { frame.add(v.id); frame.add(who.id); } }
  const left = ws.filter((r) => r !== first && r.upos !== "PUNCT" && !frame.has(r.id));
  // something is ADDED only if it has a verb of no kind and carries a content word: "no, I mean it" adds nothing a question can take
  return left.length && !left.some((r) => r.upos === "VERB" || r.upos === "AUX") && left.some((r) => ["NOUN", "PROPN", "ADJ", "ADV", "NUM"].includes(r.upos)) ? left : null;
}

/** refinementOf(rows, { last }): `last` is the turn just before as the projection holds it ({ said, handled, gap }). A correction that only adds words to a question left open with a gap refines it: { of, gap, add } or null */
export function refinementOf(rows, belief) {
  const last = belief?.last; if (!last || last.handled !== false || !last.gap || !last.said) return null;
  const add = additionOf(rows); return add ? { of: last.said, gap: last.gap, add } : null;
}

const dayOf = (now) => new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()));

/** routeOf(rows, { now }) → { shape, demand, marks }: the demand is null for a question that makes none */
export function routeOf(rows, { now = new Date(), belief = null } = {}) {
  const marks = aheadOf(rows), refines = refinementOf(rows, belief);
  return { shape: marks ? "event_time_ahead" : null, demand: marks ? { kind: "dated_from", from: dayOf(now), via: marks.via } : null, marks, refines };
}

/** does a source's sentence (as the reader's rows) meet the demand? A demand of none is met by everything. */
export function meets(demand, rows) {
  if (!demand) return true;
  const d = dateStated(rows);
  return !!d && d.getTime() >= demand.from.getTime();
}

/** the reply when a demand cannot be met, as a typed gap: whether a source was read and showed no date from today on, or none could be asked */
export const noLive = (read, web = false) => read
  ? { gap: "no_dated_sentence", text: `I have no live source for what is under way or still to come, and no sentence I read ${web ? "on Wikipedia or the web" : "on Wikipedia"} gives a date from today on.` }
  : { gap: "no_live_source", text: "I have no live source for what is under way or still to come." };
