// chat/kin-facts.mjs — JANUS'S DICTIONARY ENTRIES, EXTRACTED FROM WHAT YOU TOLD. janus reasons over kin facts ({ rel, a, b } with a giver
// and a witness); this file reads those facts OUT of the told record through the reader's own rows, so it works in any language the
// lexicon carries terms for (English atoms + the russian terms in kin-lexicon.json) and any language the reader gives a dependency tree for.
//
// The construction read (a copular identity in UD, matched on relations not words):  <subject> [is] <possessor>'s <kin term>
//   subject   the noun of the clause (nsubj)
//   possessor a possessive dependent of the term (nmod:poss), or a proper-noun nmod/obl ("the sister of Ana")
//   kin term  a NOUN whose lemma is an ATOM of the lexicon (mother, sister, wife, son …), directed by the atom's `end`
// A term the lexicon marks with a sex also yields a sex fact (giver: the term's own lexical giver, witness: its gloss), so janus's composite
// derivations (uncle / aunt = a male/female sibling of a parent) can filter by it. Composites are DERIVED by janus, never looked up here.
//
// Pure: rows in, fact SPECS out; janus's `makeFact` is the one that refuses a spec with no giver or a witness that is not a byte span.
const low = (s) => String(s ?? "").toLowerCase();

/** the atom table: lemma → { rel, end, sex, giver, witness }, from the lexicon's atoms and its russian terms (inflections unfolded). */
export function atomTable(lexicon) {
  const atoms = {};
  if (!lexicon) return atoms;
  const english = lexicon.atoms ?? {}, russian = lexicon.russian ?? {}, forms = lexicon.russian_forms ?? {};
  const put = (term, rule) => { if (rule && ["parent_of", "sibling_of", "spouse_of"].includes(rule.rel)) atoms[low(term)] = { rel: rule.rel, end: rule.end ?? null, sex: rule.sex ?? null, giver: rule.giver, witness: rule.witness }; };
  for (const [term, a] of Object.entries(english)) put(term, a);
  for (const [term, r] of Object.entries(russian)) {
    if (r?.kind !== "atom") continue;
    const en = english[r.en]; if (!en) continue;
    put(term, { rel: en.rel, end: en.end, sex: en.sex, giver: en.giver ?? r.giver, witness: en.witness ?? r.witness });
    for (const [f, base] of Object.entries(forms)) if (base === term) put(f, { rel: en.rel, end: en.end, sex: en.sex, giver: en.giver ?? r.giver, witness: en.witness ?? r.witness });
  }
  return atoms;
}

const ATOMIC = new Set(["parent_of", "sibling_of", "spouse_of"]);

/** kinFactsFrom({ sentences, atoms, refName, id }) -> [{ rel, a, b?, value?, giver, witness }].
 *   sentences [ { order, offset, text, rows, told } ]  (only `told` sentences are read: a giver's page is not the person's own say)
 *   refName   (form) -> the caller's opaque referent key, or null
 *   id        the thread id, for the witness's byte span (`<id>#from-to`) */
export function kinFactsFrom({ sentences = [], atoms = null, refName = () => null, id = "thread" } = {}) {
  const out = [];
  if (!atoms) return out;
  const lem = (r) => low(r?.lemma ?? r?.form);
  const ref = (r) => refName(String(r?.form ?? r?.lemma ?? ""));
  const isProp = (r) => r?.upos === "PROPN";
  for (const s of sentences) {
    if (!s?.told) continue;
    const rows = s.rows ?? [];
    for (const t of rows) {
      if ((t.upos !== "NOUN" && t.upos !== "PROPN") || !ATOMIC.has(atoms[lem(t)]?.rel)) continue;
      const rule = atoms[lem(t)], kids = rows.filter((x) => x.head === t.id);
      const subj = kids.find((x) => String(x.deprel).startsWith("nsubj"));
      const poss = kids.find((x) => String(x.deprel) === "nmod:poss") ?? kids.find((x) => (x.deprel === "nmod" || x.deprel === "obl") && isProp(x));
      if (!subj || !poss) continue;                       // a kin noun with no subject or owner says nothing two beings
      const a = ref(subj), b = ref(poss); if (!a || !b) continue;   // e.g. a pronoun we have not bound: leave it, never guess
      const witness = `${id}#${s.offset}-${s.offset + Math.max(1, String(s.text ?? "").length)}`;
      if (rule.rel === "parent_of") out.push({ rel: "parent_of", a: rule.end === "a" ? a : b, b: rule.end === "a" ? b : a, giver: "presented", witness });
      else out.push({ rel: rule.rel, a, b, giver: "presented", witness });
      if (rule.sex) out.push({ rel: "sex", a, value: rule.sex, giver: rule.giver, witness: rule.witness });
    }
  }
  return out;
}
