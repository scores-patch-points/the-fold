// reason.mjs — WHAT FOLLOWS FROM WHAT YOU TOLD ME, said with the sentences it follows from. Each rule has a named ground, never a hand-typed fact:
//   the other side of a hand-over ("who bought it?" after "sold it to Anna"): WordNet lists buy and sell as opposites (janus word-ties)
//   who has it now: the last told hand-over (the engine's declared give ⇒ have)
//   comparisons ("who is the tallest?"): the comparative degree the reader marks is an order, followed through
//   family ("who is Lily's grandmother?"): janus's kinship rules, read from the dictionary's glosses
//   where it is now: the last sentence that places it, quoted, not interpreted
// Every answer is "going by what you told me". Where the told sentences do not settle it, null: the other routes answer.
// It reads English rows; another language comes through pivot.mjs, and `name` and `rests` carry what to quote back.
import { clausesFor } from "./slot.mjs";
import { deriveKinRule } from "./kin-rule.mjs";

const low = (w) => String(w ?? "").toLowerCase();
const feats = (r) => String(r?.feats ?? "").split("|");
const wordOf = (r) => low(r?.lemma ?? r?.form);
// the hand-overs after which the one it went to holds it, and the ones after which the doer does (DECLARED, English, as engine.mjs DERIVATIONS)
const GAVE = new Set(["give", "hand", "send", "lend", "pass", "sell", "mail", "email"]);
const GOT = new Set(["buy", "borrow", "receive", "get", "take", "rent"]);
const HOLDS = new Set(["have", "hold", "own", "keep"]);
const going = (sentences) => `going by what you told me: ${[...new Set(sentences)].map((s) => `“${s}”`).join(" ")}`;
const answer = (name, rests, how, text = `${name}, ${going(rests)}`) => ({ type: "answer", handled: true, name, rests: [...new Set(rests)], text, cites: [{ label: "what you told me" }], evidence: [...new Set(rests)].map((t) => ({ text: t })), trace: [{ step: "reason", how }] });
// "I" in what you told me is you
const toYou = (name) => (["i", "me", "myself"].includes(low(name)) ? "You" : name);

// ---- COMPARISONS
/** edges [more, less, adjective, sentence] from the comparatives the reader marks ("Alice is taller than Bob") */
export function comparisons(told) {
  const out = [];
  for (const p of told) for (const a of p.rows.filter((r) => r.upos === "ADJ" && feats(r).includes("Degree=Cmp"))) {
    const more = p.rows.find((r) => r.head === a.id && String(r.deprel).startsWith("nsubj"));
    const than = p.rows.find((r) => r.head === a.id && p.rows.some((m) => m.head === r.id && wordOf(m) === "than"));
    if (more && than) out.push([more.form, than.form, wordOf(a), p.text]);
  }
  return out;
}
const chainFrom = (edges, from, to, seen = new Set()) => {
  for (const e of edges.filter((x) => low(x[0]) === low(from) && !seen.has(x))) {
    seen.add(e);
    if (low(e[1]) === low(to)) return [e];
    const rest = chainFrom(edges, e[1], to, seen); if (rest) return [e, ...rest];
  }
  return null;
};
function compare(rows, told, opposite) {
  // the reader tags some comparatives in questions as adverbs ("is the Orne longer than ...?"): the degree mark is what counts
  const adj = rows.find((r) => (r.upos === "ADJ" || r.upos === "ADV") && (feats(r).includes("Degree=Cmp") || feats(r).includes("Degree=Sup"))); if (!adj) return null;
  const all = comparisons(told); if (!all.length) return null;
  const mine = wordOf(adj);
  // "shorter than" is the order of "taller than" the other way round, where WordNet lists the two adjectives as opposites
  const edges = all.map(([a, b, w, s]) => (w === mine ? [a, b, w, s] : opposite("adj", w, mine) ? [b, a, mine, s] : null)).filter(Boolean);
  if (!edges.length) return null;
  const subject = rows.find((r) => String(r.deprel).startsWith("nsubj"));
  if (feats(adj).includes("Degree=Cmp")) {
    const than = rows.find((r) => rows.some((m) => m.head === r.id && wordOf(m) === "than"));
    if (!subject || !than) return null;
    const yes = chainFrom(edges, subject.form, than.form), no = chainFrom(edges, than.form, subject.form), way = yes ?? no;
    if (!way) return null;
    const rests = way.map((e) => e[3]), word = yes ? "Yes" : "No";
    return answer(word, rests, "comparison");
  }
  const names = [...new Set(edges.flatMap((e) => [e[0], e[1]]))];
  const top = names.filter((n) => names.every((m) => m === n || chainFrom(edges, n, m)));
  if (top.length === 1) return answer(toYou(top[0]), edges.map((e) => e[3]), "comparison");
  const unbeaten = names.filter((n) => !edges.some((e) => low(e[1]) === low(n)));
  return answer(null, edges.map((e) => e[3]), "comparison_open", `I can't tell from what you've told me whether ${unbeaten.map(toYou).join(" or ")} is the ${adj.form.toLowerCase()}.`);
}

// ---- HAND-OVERS
const participant = (c, ...roles) => roles.map((role) => c.participants.find((p) => p.role === role)).find(Boolean) ?? null;
const named = (told, p) => { if (!p) return null; for (const s of told) { const r = s.rows.find((x) => wordOf(x) === low(p.says) && x.upos === "PROPN"); if (r) return r.form; } return toYou(p.says); };
/** the told claims that move `what` from one holder to another, oldest first, each with who holds it after */
function moves(claims, what, like) {
  // a verb that shares a WordNet sense with a listed one is one too (the reader takes "lent" for "loan")
  const gave = like(claims.map((c) => low(c.pred)), GAVE), got = like(claims.map((c) => low(c.pred)), GOT);
  return claims.filter((c) => c.asserted !== false && !c.deny && (gave.has(low(c.pred)) || got.has(low(c.pred))))
    .map((c) => ({ c, object: participant(c, "karman"), holder: gave.has(low(c.pred)) ? participant(c, "sampradāna") : participant(c, "kartṛ") }))
    .filter((m) => m.object && (what === null || low(m.object.says) === what));
}
function possession(rows, claims, told, like) {
  const verb = rows.find((r) => r.upos === "VERB" && HOLDS.has(wordOf(r))); if (!verb) return null;
  const object = rows.find((r) => r.head === verb.id && r.deprel === "obj"), subject = rows.find((r) => r.head === verb.id && String(r.deprel).startsWith("nsubj"));
  if (!object || !subject) return null;
  const chain = moves(claims, object.upos === "PRON" ? null : wordOf(object), like), last = chain.at(-1);
  if (!last?.holder) return null;
  const holder = named(told, last.holder);
  if (wordOf(subject) === "who") return answer(holder, [last.c.sentence], "holds_now");
  if (subject.upos !== "PROPN") return null;
  const asked = low(subject.form);
  if (low(holder) === asked) return answer("Yes", [last.c.sentence], "holds_now");
  const hadIt = chain.some((m) => m.c.participants.some((p) => low(p.says) === asked));
  return hadIt ? answer("Not any more", [last.c.sentence], "holds_now") : null;
}
/** "who bought it?" after "Bertrand sold it to Anna": the other end of the same hand-over, where WordNet lists the two verbs as opposites */
function converse(rows, claims, told, opposite) {
  const verb = rows.find((r) => r.head === 0 && r.upos === "VERB"); if (!verb) return null;
  const who = rows.find((r) => r.head === verb.id && String(r.deprel).startsWith("nsubj") && wordOf(r) === "who"); if (!who) return null;
  const asked = wordOf(verb); if (claims.some((c) => low(c.pred) === asked)) return null;   // told with that very word: the engine answers
  const object = rows.find((r) => r.head === verb.id && r.deprel === "obj");
  const fits = claims.filter((c) => c.asserted !== false && !c.deny && opposite("verb", asked, low(c.pred))).map((c) => ({ c, object: participant(c, "karman"), other: participant(c, "sampradāna", "apādāna") }))
    .filter((m) => m.other && m.object && (!object || object.upos === "PRON" || low(m.object.says) === wordOf(object)));
  if (!fits.length || new Set(fits.map((m) => low(m.other.says))).size !== 1) return null;   // none, or more than one it could be
  const m = fits.at(-1);
  return answer(named(told, m.other), [m.c.sentence], "converse");
}

// ---- WHERE IT IS NOW
function placed(rows, claims) {
  if (!rows.some((r) => wordOf(r) === "where")) return null;
  if (rows.some((r) => r.upos === "VERB") || !rows.some((r) => r.upos === "AUX" && wordOf(r) === "be")) return null;   // "where is it?", not "where does she work?"
  const what = rows.find((r) => (r.upos === "NOUN" || r.upos === "PROPN") && (String(r.deprel).startsWith("nsubj") || r.head === 0)); if (!what) return null;
  const found = claims.filter((c) => c.asserted !== false && c.participants.some((p) => low(p.says) === wordOf(what)) && c.participants.some((p) => p.role === "adhikaraṇa"));
  if (!found.length) return null;
  const last = found.at(-1);
  return answer(null, [last.sentence], "last_place", `The last you told me: “${last.sentence}”`);
}

// ---- A NAME SAID BESIDE A NOUN: "my sister Kim" answers "what is my sister's name?"
function nameSaid(rows, told) {
  const asked = rows.find((r) => wordOf(r) === "name" && r.upos === "NOUN"); if (!asked || !rows.some((r) => wordOf(r) === "what")) return null;
  const owner = rows.find((r) => r.head === asked.id && String(r.deprel).startsWith("nmod") && (r.upos === "NOUN")); if (!owner) return null;
  const found = [];
  for (const p of told) for (const n of p.rows.filter((r) => wordOf(r) === wordOf(owner))) {
    const given = p.rows.find((r) => r.upos === "PROPN" && ((r.head === n.id && ["appos", "flat", "compound"].includes(r.deprel)) || (r.id === n.head && ["nmod", "appos", "compound"].includes(n.deprel))));
    if (given) found.push([given.form, p.text]);
  }
  return found.length && new Set(found.map((f) => f[0])).size === 1 ? answer(found.at(-1)[0], [found.at(-1)[1]], "name_said") : null;
}

// ---- FAMILY, by janus's own rules
/** kin facts the told sentences state, in janus's shape: "X is Y's mother", "Y has a daughter named X", "Y's son X" */
export function kinFactsFrom(told, rules, rowsOf) {
  const facts = [], derived = new Map(), term = (r) => (r && r.upos === "NOUN" && (rules.atoms[wordOf(r)] || rules.composites[wordOf(r)]) ? wordOf(r) : null);
  for (const p of told) for (const n of p.rows) {
    const t = term(n); if (!t) continue;
    const kids = p.rows.filter((r) => r.head === n.id), verb = p.rows.find((r) => r.id === n.head);
    const owner = kids.find((r) => r.deprel === "nmod:poss" && r.upos === "PROPN")?.form
      ?? (verb && wordOf(verb) === "have" && n.deprel === "obj" ? p.rows.find((r) => r.head === verb.id && String(r.deprel).startsWith("nsubj") && r.upos === "PROPN")?.form : null);
    const subject = kids.some((r) => r.deprel === "cop") ? kids.find((r) => String(r.deprel).startsWith("nsubj") && r.upos === "PROPN")?.form : null;
    const namer = kids.find((r) => r.deprel === "acl" && ["name", "call"].includes(wordOf(r)));
    const given = kids.find((r) => ["appos", "flat"].includes(r.deprel) && r.upos === "PROPN")?.form ?? (namer ? p.rows.find((r) => r.head === namer.id && r.upos === "PROPN")?.form : null);
    const who = subject ?? given; if (!who || !owner || who === owner) continue;
    const base = { giver: "you", witness: `told#${p.order}-${p.order + 1}` }, atom = rules.atoms[t];
    if (atom) {
      // THE RELATION EMERGES from the entry's own gloss (kin-rule.mjs), for its giver and language; the baked rel/end/sex is the fallback cache.
      const d = rowsOf && !derived.has(t) ? (derived.set(t, deriveKinRule(t, atom.witness ?? t, { rowsOf })), derived.get(t)) : derived.get(t);
      const rel = d?.rel ?? atom.rel, end = d?.end ?? atom.end, sex = d?.sex ?? atom.sex;
      if (rel === "sibling_of" || rel === "spouse_of") facts.push({ ...base, rel, a: who, b: owner });
      else if (rel === "parent_of") facts.push(end === "a" ? { ...base, rel: "parent_of", a: who, b: owner } : { ...base, rel: "parent_of", a: owner, b: who });
      if (sex) facts.push({ ...base, rel: "sex", a: who, value: sex });
    }
    facts.push({ ...base, rel: "term", term: t, a: who, b: owner });
  }
  return facts;
}
function family(rows, told, janus, rowsOf) {
  if (!janus?.on || !janus.rules || !rows.some((r) => ["who", "whom"].includes(wordOf(r)))) return null;
  const noun = rows.find((r) => r.upos === "NOUN" && (janus.rules.composites[wordOf(r)] || janus.rules.atoms[wordOf(r)])); if (!noun) return null;
  const of = rows.find((r) => r.head === noun.id && r.deprel === "nmod:poss" && r.upos === "PROPN")?.form; if (!of) return null;
  const facts = kinFactsFrom(told, janus.rules, rowsOf); if (!facts.length) return null;
  const out = janus.kinship.deriveKin({ term: wordOf(noun), of }, { base: janus.kinship.factBase(facts), rules: janus.rules });
  if (out.state !== "answered" || out.items.length !== 1) return null;
  const orders = [...new Set(out.items[0].derivations[0].steps.filter((s) => s.kind === "fact").map((s) => Number(String(s.witness).split("#")[1]?.split("-")[0])))].sort((a, b) => a - b);
  const rests = orders.map((o) => told.find((p) => p.order === o)?.text).filter(Boolean); if (!rests.length) return null;
  return answer(out.items[0].who, rests, "kinship");
}

/** reasonReply(message, { told: [{ order, text, rows }], cast, rowsOf, janus, ties }) -> a reply, or null. ties: janus wordnetTies */
export async function reasonReply(message, { told, cast, rowsOf, janus = null, ties = null }) {
  const text = String(message ?? "").trim(); if (!text.endsWith("?") || !told.length) return null;
  const rows = rowsOf(text) ?? []; if (!rows.length) return null;
  const cache = new Map();
  const opposite = (pos, a, b) => { if (!ties) return false; const k = `${pos}|${a}|${b}`; if (!cache.has(k)) { try { cache.set(k, ties([[pos, a, b]])[k]?.r === "opposite"); } catch { cache.set(k, false); } } return cache.get(k); };
  const quick = compare(rows, told, opposite) ?? nameSaid(rows, told) ?? family(rows, told, janus, rowsOf);
  if (quick) return { ...quick, question: text };
  const claims = await clausesFor(told, cast, { thread: told });
  // which of these verbs are, by WordNet, one of the listed ones: asked in one go
  const like = (verbs, listed) => {
    const out = new Set(verbs.filter((v) => listed.has(v))), unsure = [...new Set(verbs.filter((v) => v && !listed.has(v)))];
    if (ties && unsure.length) { try { const t = ties(unsure.flatMap((v) => [...listed].map((l) => ["verb", v, l]))); for (const v of unsure) if ([...listed].some((l) => t[`verb|${v}|${l}`]?.r === "same")) out.add(v); } catch { /* no WordNet: the listed words only */ } }
    return out;
  };
  const out = possession(rows, claims, told, like) ?? converse(rows, claims, told, opposite) ?? placed(rows, claims);
  return out ? { ...out, question: text } : null;
}
