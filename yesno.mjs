// native/chat/yesno.mjs — A YES-OR-NO QUESTION about what was told is answered plainly: yes or no, the sentence it rests on, and, where the one asked about
// was never said to have done it, that, with what was said of others. Read from referent-ID EOT claims: the same event done by the same being; no model.
// DECLARED, typed in, English: a yes-or-no question opens with a helping verb and ends with a question mark.
import { clausesFor } from "./slot.mjs";
const low = (w) => String(w ?? "").toLowerCase();
const HELPERS = new Set(["do", "be", "have", "can", "could", "will", "would", "may", "might", "should", "must"]);
export const isYesNo = (rows, text) => { const first = (rows ?? []).find((x) => x.upos !== "PUNCT"); return !!first && String(text).trim().endsWith("?") && first.upos === "AUX" && HELPERS.has(low(first.lemma)); };
const quote = (xs) => [...new Set(xs.map((c) => c.sentence))].slice(-2).map((s) => `“${s}”`).join(" ");
/** answerYesNo(question claim, told claims) -> { text, rests, said: "yes" | "no" | "not settled" | "not told" } | null */
export function answerYesNo(q, told) {
  if (!q?.roles?.["kartṛ"]) return null;
  const event = told.filter((c) => low(c.pred) === low(q.pred)), mine = event.filter((c) => (c.participants?.filter((p) => p.role === "kartṛ").map((p) => p.ref) ?? [c.roles["kartṛ"]]).includes(q.roles["kartṛ"]));
  // only what was STATED decides yes or no: a claim said as possible, wondered or reported (asserted false) is quoted as it stands
  const stated = mine.filter((c) => c.asserted !== false);
  if (mine.length && !stated.length) return { said: "not settled", rests: [mine.at(-1).sentence], text: `That isn't settled. What you told me: ${quote([mine.at(-1)])}` };
  if (stated.length) { const c = stated.at(-1), yes = !!c.deny === !!q.deny; return { said: yes ? "yes" : "no", rests: [c.sentence], text: `${yes ? "Yes" : "No"}. You told me: ${quote([c])}` }; }
  return event.length ? { said: "not told", rests: event.map((c) => c.sentence), text: `You haven't told me that. What you did tell me is about someone else: ${quote(event)}` } : null;
}
/** yesNoReply(message, { parse (what was told), cast, rowsOf }) -> a reply, or null */
export async function yesNoReply(message, { parse, cast, rowsOf }) {
  const rows = rowsOf(message) ?? []; if (!parse.length || !isYesNo(rows, message)) return null;
  const asked = (await clausesFor([{ order: null, text: message, rows }], cast, { thread: parse })).find((c) => c.relation === "root");
  const a = answerYesNo(asked, await clausesFor(parse, cast, { thread: parse })); if (!a) return null;
  return { type: "answer", handled: a.said !== "not told", question: message, text: a.text, cites: [{ label: "what you told me" }], evidence: a.rests.map((t) => ({ text: t })), trace: [{ step: "yes_no", said: a.said }] };
}
