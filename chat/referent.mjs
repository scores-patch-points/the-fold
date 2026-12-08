// native/chat/referent.mjs — WHAT IS POSSIBLE AND WHAT IS PROBABLE FOR A REFERENT, BY HOLON POSITION (the owner, 2026-11-24: "low = possibility, high = probability ... low vs high is about holon position").
// Wilber's tenet 6, which the owner pasted: "the lower sets the possibilities of the higher; the higher sets the probabilities of the lower". The corpus is a holarchy (a use, a document, a collection, the corpus).
//   POSSIBLE  at a holon is what the holons BELOW it witness: the union of the verbs a use of the noun is seen under in its parts. No count line, no rank: a verb is possible where a use of it is witnessed.
//             So it rises with position: what is possible in the corpus is the union of what is possible in each collection, and a verb can be possible in one collection and not witnessed in another.
//   PROBABLE  at a holon is set from the holon ABOVE: P(verb | noun) inside the whole, the share of the noun's uses. It differs at each level, and for a thread it is the mixture over the collections the thread's own
//             pairs say it sits in.
// Pure over the door it is handed (ylir-collections.mjs); nothing is written. Every figure is a count the corpus holds, with its denominator.
export function referentOf({ colls = null }, noun, { k = 8, whole = null, coll = null } = {}) {
  if (!colls) return { noun, gap: "no_collections", why: "the by-collection store is not built (node eval/ylir-heads/build-by-collection.mjs)" };
  const corpus = colls.possible(noun);
  const names = colls.collections.map((c) => c.coll), per = names.map((c) => ({ coll: c, uses: colls.uses(noun, c), possible: colls.possible(noun, c).length })).filter((x) => x.possible > 0).sort((a, b) => b.uses - a.uses);
  const out = {
    noun,
    possible: {
      corpus: corpus.length,
      byCollection: per,
      // possible in the corpus because one collection witnesses it, and witnessed in only one: the narrowest possibilities
      inOneCollectionOnly: corpus.filter((x) => x.collections === 1).length,
      // possible in the corpus and not witnessed in the collection asked about: possible one level up, not here
      elsewhere: coll ? (() => { const here = new Set(colls.possible(noun, coll).map((x) => x.verb)); return corpus.filter((x) => !here.has(x.verb)).length; })() : null,
    },
    probable: { uses: colls.uses(noun), corpus: colls.top(noun, { k }) },
  };
  if (coll) out.probable.collection = { coll, uses: colls.uses(noun, coll), top: colls.top(noun, { coll, k }) };
  out.probable.byCollection = per.filter((x) => x.uses > 0).map((x) => ({ coll: x.coll, uses: x.uses, top: colls.top(noun, { coll: x.coll, k: 3 }) }));
  if (whole) {
    const verbs = [...new Set([...out.probable.corpus.map((x) => x.verb), ...out.probable.byCollection.flatMap((x) => x.top.map((y) => y.verb))])];
    out.probable.thread = { posterior: whole.posterior.slice(0, 3), evidence: whole.evidence, top: verbs.map((v) => ({ verb: v, p: colls.mixture(v, noun, whole) })).filter((x) => x.p != null).sort((a, b) => b.p - a.p).slice(0, k) };
  }
  return out;
}
