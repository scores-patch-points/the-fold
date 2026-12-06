// native/chat/ground.mjs — GROUND BEFORE LOOKUP (PLAN-GROUND-FIGURE-PATTERN.md step 1; the owner, 2026-12-05: "Ground, figure, pattern"). What the
// conversation already holds is not a figure to go and fetch: asked "where was the farmer from?" about a farmer you told it of, the chat looked up
// Wikipedia's "Farmer". Where every definite thing a question is about has been told, and the question brings no new name, nothing is asked outside and the
// gap is named about what was told.
// DECLARED, typed in, English: definite is "the", "this", "that", an owner, or a third-person pronoun; a noun is taken as the told one of the same head (a
// nomination, as elsewhere); a proper name not told is a new figure and may be looked up.
const low = (w) => String(w ?? "").toLowerCase();
const DEFINITE = new Set(["the", "this", "that", "these", "those"]);

/** groundOf(rows of the question, parse of what was told, { given(order) }) -> { about: [words], sentences: [told] } | null */
export function groundOf(rows, parse, { given = () => false } = {}) {
  const mine = (parse ?? []).filter((p) => !given(p.order)); if (!rows?.length || !mine.length) return null;
  const toldNouns = new Set(mine.flatMap((p) => p.rows.filter((x) => x.upos === "NOUN" || x.upos === "PROPN").map((x) => low(x.lemma))));
  if (rows.some((x) => x.upos === "PROPN" && !toldNouns.has(low(x.lemma)))) return null;
  const definite = rows.filter((x) => (x.upos === "PROPN") || (x.upos === "NOUN" && rows.some((y) => y.head === x.id && ((y.upos === "DET" && DEFINITE.has(low(y.form))) || String(y.deprel).startsWith("nmod:poss")))));
  const pronouns = rows.filter((x) => x.upos === "PRON" && ["he", "she", "it", "they", "him", "her", "them"].includes(low(x.form)));
  if (!definite.length && !pronouns.length) return null;
  if (definite.some((x) => !toldNouns.has(low(x.lemma)))) return null;
  const about = definite.map((x) => low(x.lemma));
  const sentences = mine.filter((p) => !about.length || p.rows.some((x) => about.includes(low(x.lemma)))).map((p) => p.text);
  return { about, sentences: sentences.length ? sentences : mine.map((p) => p.text) };
}
/** the reply that names the gap, about what was told */
export function groundGap(g) {
  const what = g.about.length ? ` about the ${g.about[0]}` : "";
  return `You haven't told me that${what}. What you did tell me: ${g.sentences.slice(-3).map((s) => `“${s}”`).join(" ")}`;
}

/** onlyAsOwner(question rows, parse) -> the name asked about as itself that was only ever told as someone's owner ("Anna's brother" says nothing of Anna) */
export function onlyAsOwner(rows, parse) {
  for (const q of rows ?? []) {
    if (q.upos !== "PROPN" || String(q.deprel).startsWith("nmod")) continue;
    const told = (parse ?? []).flatMap((p) => p.rows.filter((x) => low(x.lemma) === low(q.lemma)).map((x) => ({ x, text: p.text })));
    if (told.length && told.every((t) => String(t.x.deprel).startsWith("nmod:poss"))) return { name: q.form, sentences: [...new Set(told.map((t) => t.text))] };
  }
  return null;
}
