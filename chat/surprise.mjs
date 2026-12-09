// chat/surprise.mjs — PARSERS ARE STEERED TO BY THE SURPRISE THEY REMOVE, and what a message does to what is believed is measured on the graph of referents.
// FOUR MEASURES, kept apart and never blended into one score (kernel/bayes-surprise.js and kernel/consequential-surprise.js say why):
//   word surprisal    −log2 p(word) under the English prior (UD English EWT counts, pos-eng.json), before it is read. A parser that places a word in its frame removes that
//                     word's bits; what no parser places is left over. Steering: of the parsers that account for the whole message, the one removing the most bits answers.
//   belief surprisal  −log2 p(edge) under the holograph of the thread's claims, before the claim is taken in. An edge is (referent, predicate) → referent, by address.
//   Bayesian          how far admitting the edge moved that belief, in bits.
//   consequential     the part of that movement landing on a referent that more rests on than chance would (the kernel's null, at the pValue declared below).
// The rule steered by is the owner's, from the-fold/language-loop.mjs: a source that saves no bits is off. Counting a placed word as fully expected is a simplification, declared:
// the parser's own frame is not charged for.
// No number here decides what is true. Pure apart from the prior, which is read once through the reader's own prior door.
import { priorJson } from "../../Zenodotus/native/the-fold/prior-source.mjs";
import { createHolograph, predict } from "../../Zenodotus/native/kernel/bayes-surprise.js";
import { consequentialSurprise } from "../../Zenodotus/native/kernel/consequential-surprise.js";
import { dependentsIndex } from "../../Zenodotus/native/kernel/cascade.js";

export const ALPHA = 1;        // Laplace, declared (the kernel's default)
export const P_VALUE = 0.05;   // the bar for "load-bearing", declared as the kernel requires; a typed gap would be better than a quieter default

const PRIORS = new Map();   // one language's word counts at a time, never another's in its place
function prior(stem) {
  if (PRIORS.has(stem)) return PRIORS.get(stem);
  const p = priorJson(`pos-${stem}.json`);
  const count = p?.forms ? new Map(Object.entries(p.forms).map(([f, tags]) => [f.toLowerCase(), Object.values(tags).reduce((a, b) => a + b, 0)])) : null;
  const got = count ? { count, total: [...count.values()].reduce((a, b) => a + b, 0), giver: p.provenance?.giver ?? `pos-${stem}.json` } : null;
  PRIORS.set(stem, got);
  return got;
}
const bitsOf = (p, form) => -Math.log2(((p.count.get(String(form).toLowerCase()) ?? 0) + ALPHA) / (p.total + ALPHA * (p.count.size + 1)));
const round = (x) => Math.round(x * 100) / 100;

/** the words of a message, each with how unexpected it was */
export function wordSurprisal(rows, stem = "eng") {
  const p = prior(stem);
  if (!p) return { gap: "no_word_prior", language: stem };
  const words = (rows ?? []).filter((r) => r.upos !== "PUNCT").map((r) => ({ id: r.id, form: r.form, bits: round(bitsOf(p, r.form)) }));
  return { language: stem, giver: p.giver, words, total: round(words.reduce((a, w) => a + w.bits, 0)) };
}

/**
 * steer(rows, parsers, ctx) → { surprisal, readings: [{ parser, found, accounts, removes, leaves, complete }], chosen }
 * A parser is { id, parse(rows, ctx) → { found, accounts: [row ids], answer | null } }. Every parser's reading is kept, answered or not: what none of them removes is
 * where a parser is missing.
 */
export function steer(rows, parsers, ctx = {}) {
  const surprisal = wordSurprisal(rows, ctx.stem ?? "eng");
  const bits = new Map((surprisal.words ?? []).map((w) => [w.id, w.bits]));
  const readings = parsers.map((p) => {
    let got; try { got = p.parse(rows, ctx) ?? {}; } catch (e) { got = { error: String(e?.message ?? e).slice(0, 160) }; }
    const accounts = [...new Set(got.accounts ?? [])].filter((id) => bits.has(id));
    const removes = round(accounts.reduce((a, id) => a + bits.get(id), 0));
    return { parser: p.id, found: got.found ?? null, accounts, removes, leaves: round((surprisal.total ?? 0) - removes), complete: !!got.answer, answer: got.answer ?? null, ...(got.error ? { error: got.error } : {}) };
  });
  const chosen = readings.filter((r) => r.complete).sort((a, b) => b.removes - a.removes)[0] ?? null;
  return { surprisal, readings, chosen };
}

/** the thread's belief, as edges between referents. take(claims) → what each new edge cost and moved, then holds it */
export function beliefGraph() {
  const slots = new Map(), held = [];   // one holograph a slot, so admitting one edge moves nothing else
  const edgesOf = (c) => {
    const parts = (c.participants ?? []).filter((p) => p.ref), first = parts.find((p) => p.role === "kartr" || p.role === "kartṛ") ?? parts[0];
    if (!first) return [];
    const others = parts.filter((p) => p !== first);
    const polarity = c.deny ? "not " : "";
    return others.length ? others.map((o) => ({ slot: `${first.ref} ${polarity}${c.pred} ${o.role}`, value: o.ref, refs: [first.ref, o.ref] })) : [{ slot: `${polarity}${c.pred} ${first.role}`, value: first.ref, refs: [first.ref] }];
  };
  return {
    take(claims) {
      const edges = [];
      for (const c of claims ?? []) {
        if (c.asserted === false) { edges.push({ gap: "not_asserted", pred: c.pred }); continue; }   // a possible or reported clause is not taken in as believed
        for (const e of edgesOf(c)) {
          const h = slots.get(e.slot) ?? createHolograph({ alpha: ALPHA });
          const belief = predict(h, e.slot, e.value).bits;
          held.push({ id: `edge:${held.length}`, refs: e.refs });
          const index = dependentsIndex(held, (x) => x.refs);
          const moved = consequentialSurprise(h, { [e.slot]: e.value }, { index, seedsOf: () => [e.value], pValue: P_VALUE });
          slots.set(e.slot, h);
          edges.push({ slot: e.slot, value: e.value, beliefSurprisal: round(belief), bayes: round(moved.bayes ?? moved.bayesBits ?? 0), consequential: round(moved.consequentialBits ?? 0), local: round(moved.localBits ?? 0) });
        }
      }
      return { pValue: P_VALUE, edges };
    },
  };
}
