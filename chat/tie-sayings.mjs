// native/chat/tie-sayings.mjs — THE PERSON ACCEPTS OR REFUSES A TIE BY SAYING SO IN THE CHAT (the owner, 2026-12-11: "i dont want to manually decide for janus, we interact with the beliefs through chatting").
// janus OFFERS a tie between two words; whether it counts is the person's, and Penelope's asker (organs/asker.mjs) reads it as testimony: "meaning:<word>:<giver>:<other>: they accept (affirm) or refuse (deny) that one tie". Nothing is clicked.
// The chat ASKS, in the conversation, when a verdict turns on a tie; the person's next message is the answer, and this file reads it from the reader's rows, never from a list of words:
//   a bare answer          the message opens with an interjection the reader marks Polarity=Pos ("Yes", "Yeah") → affirm every tie that was asked and is still open; Polarity=Neg on the opening interjection or particle ("No", "Not really") → refuse them.
//                          An answer the reader marks neither way ("Okay", "Sure") says nothing: the question stays open and is not asked twice.
//   a statement of the tie  a clause whose subject and predicate are the two words of an offered tie: "A car is an automobile." (the one-way tie Penelope's asker itself reads from a person's own clause) → affirm; the same with
//                          a negative polarity on the clause ("Purchase is not buy.") → refuse. A clause that merely contains both words ("Mina purchases a car and buys a bike.") says nothing about the tie.
// A question is never an answer. Pure: rows in, sayings out.

const feats = (r) => String(r?.feats ?? "").split("|");
const low = (s) => String(s ?? "").toLowerCase();
const lemma = (r) => low(r?.lemma ?? r?.form);

/** the polarity the reader marked on the opening word of the message: "pos" | "neg" | null */
export function openingPolarity(rows) {
  const first = (rows ?? []).find((r) => r.upos !== "PUNCT"); if (!first || !["INTJ", "PART", "ADV"].includes(first.upos)) return null;
  const f = feats(first); return f.includes("Polarity=Pos") ? "pos" : f.includes("Polarity=Neg") ? "neg" : null;
}

/** the identity clause a tie is stated in: { negated } when the root is one word of the pair and its subject the other (copular or not), else null */
function stated(rows, pair) {
  const real = rows.filter((r) => r.upos !== "PUNCT"), root = real.find((r) => r.head === 0); if (!root) return null;
  const subj = real.find((r) => r.head === root.id && String(r.deprel).startsWith("nsubj")); if (!subj) return null;
  const [a, b] = pair.map(low), ends = [lemma(root), lemma(subj)];
  if (!(ends.includes(a) && ends.includes(b) && a !== b)) return null;
  return { negated: real.some((r) => feats(r).includes("Polarity=Neg") && (r.head === root.id || r.id === root.id)) };
}

/**
 * sayingsOf(rows, pending) → [{ id, say: "affirm" | "deny", because }]
 *   rows     the reader's rows of the person's message
 *   pending  [{ id, a, b, asked }] the ties on offer: `asked` marks the ones the chat has asked about and that are still open (a bare answer is for those)
 */
export function sayingsOf(rows, pending) {
  const list = Array.isArray(rows) ? rows : [], real = list.filter((r) => r.upos !== "PUNCT");
  if (!real.length || list.at(-1)?.form === "?" || !pending?.length) return [];
  const out = [], seen = new Set(), put = (id, say, because) => { if (!seen.has(id)) { seen.add(id); out.push({ id, say, because }); } };
  for (const t of pending) { const s = stated(list, [t.a, t.b]); if (s) put(t.id, s.negated ? "deny" : "affirm", `you said it: ${t.a} / ${t.b}`); }
  const open = openingPolarity(list);
  if (open && !out.length) for (const t of pending.filter((x) => x.asked)) put(t.id, open === "pos" ? "affirm" : "deny", `you answered ${open === "pos" ? "yes" : "no"}`);
  return out;
}

/** the question the chat puts to the person for a tie (authored chrome, English): a template filled from the two words, never model words */
export const askAbout = (t) => `Do you take “${t.b}” to mean the same as “${t.a}” here? (A tie janus offers from WordNet: say yes or no.)`;
