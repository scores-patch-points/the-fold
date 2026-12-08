// native/chat/yesno.mjs — A YES-OR-NO QUESTION about what was told is answered plainly: yes or no, the sentence it rests on, and, where the one asked about
// was never said to have done it, that, with what was said of others. Read from referent-ID EOT claims: the same event done by the same being; no model.
// EVERY PART OF THE QUESTION MUST BE IN ONE TOLD CLAIM (found 2026-12-08: only the doer was compared, so "Did Bertrand sell a car?" got "Yes" after he
// sold his horse, and "on Monday?" got "Yes" after "on Tuesday").
// DECLARED, typed in, English: a yes-or-no question opens with a helping verb and ends with a question mark.
import { clausesFor } from "./slot.mjs";
const low = (w) => String(w ?? "").toLowerCase();
const HELPERS = new Set(["do", "be", "have", "can", "could", "will", "would", "may", "might", "should", "must"]);
export const isYesNo = (rows, text) => { const first = (rows ?? []).find((x) => x.upos !== "PUNCT"); return !!first && String(text).trim().endsWith("?") && first.upos === "AUX" && HELPERS.has(low(first.lemma)); };
const quote = (xs) => [...new Set(xs.map((c) => c.sentence))].slice(-2).map((s) => `“${s}”`).join(" ");
// words that ask about the same event and name nothing more in it (DECLARED, English): "does she STILL work there?"
export const SAME_EVENT = Object.freeze(new Set(["now", "still", "currently", "presently", "already", "actually", "really", "just", "also"]));
const others = (c) => (c.participants ?? []).filter((p) => p.role !== "kartṛ");
const sameThing = (asked, told) => asked.ref === told.ref || (!String(asked.ref).startsWith("ref:") && low(asked.says) === low(told.says));
const doers = (c) => c.participants?.filter((p) => p.role === "kartṛ").map((p) => p.ref) ?? [c.roles["kartṛ"]];
/** answerYesNo(question claim, told claims) -> { text, rests, said: "yes" | "no" | "not settled" | "not told" } | null */
export function answerYesNo(q, told) {
  if (!q?.roles?.["kartṛ"]) return null;
  const event = told.filter((c) => low(c.pred) === low(q.pred)), mine = event.filter((c) => doers(c).includes(q.roles["kartṛ"]));
  // the claims that hold everything the question names, whatever role the reader gave each (it labels "at the library" differently from sentence to sentence)
  const asked = others(q).filter((p) => !SAME_EVENT.has(low(p.says))), whole = mine.filter((c) => asked.every((p) => others(c).some((x) => sameThing(p, x))));
  // only what was STATED decides yes or no: a claim said as possible, wondered or reported (asserted false) is quoted as it stands
  const stated = whole.filter((c) => c.asserted !== false);
  if (whole.length && !stated.length) return { said: "not settled", rests: [whole.at(-1).sentence], text: `That isn't settled. What you told me: ${quote([whole.at(-1)])}` };
  if (stated.length) { const c = stated.at(-1), yes = !!c.deny === !!q.deny; return { said: yes ? "yes" : "no", rests: [c.sentence], text: `${yes ? "Yes" : "No"}. You told me: ${quote([c])}` }; }
  if (!event.length) return null;
  const rests = (xs) => [...new Set(xs.map((c) => c.sentence))].slice(-2);
  // the same one did the same thing, but not all of what was asked is in it
  if (mine.length) return { said: "not told", rests: rests(mine), text: `Not that you've told me. What you did tell me: ${quote(mine)}` };
  // the one asked about is in it, in another part: "did I give Sam a book?" after "Sam gave me a book"
  const turned = event.filter((c) => others(c).some((x) => x.ref === q.roles["kartṛ"]) && asked.some((p) => doers(c).includes(p.ref)));
  if (turned.length) return { said: "not told", rests: rests(turned), text: `Not that you've told me. It was the other way round: ${quote(turned)}` };
  const named = event.some((c) => others(c).some((x) => x.ref === q.roles["kartṛ"]));
  return { said: "not told", rests: rests(event), text: `You haven't told me that. What you did tell me${named ? "" : " is about someone else"}: ${quote(event)}` };
}
/** yesNoReply(message, { parse (what was told), cast, rowsOf }) -> a reply, or null */
export async function yesNoReply(message, { parse, cast, rowsOf }) {
  const rows = rowsOf(message) ?? []; if (!parse.length || !isYesNo(rows, message)) return null;
  const asked = (await clausesFor([{ order: null, text: message, rows }], cast, { thread: parse })).find((c) => c.relation === "root");
  const a = answerYesNo(asked, await clausesFor(parse, cast, { thread: parse })); if (!a) return null;
  return { type: "answer", handled: a.said !== "not told", question: message, text: a.text, cites: [{ label: "what you told me" }], evidence: a.rests.map((t) => ({ text: t })), trace: [{ step: "yes_no", said: a.said }] };
}
