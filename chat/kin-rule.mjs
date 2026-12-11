// chat/kin-rule.mjs — THE KIN RELATION EMERGES from READING the term's gloss, for a given giver and language; never from a pre-baked table.
// Cross-capacity: the reader (its grammar) parses the gloss into marks, and this organ (janus's) maps those marks to a relation. The only thing
// DECLARED here is the reasoner's own relation vocabulary — the few words that name a kin relation and a sex — the same shape as reason.mjs's
// GAVE/HOLDS sets, not a per-term or per-language table. A gloss that does not state the relation is a TYPED GAP, never a guess.
//
// FOR WHOM: the result carries `giver` (whose gloss) and `lang` (in whose words); the relation is applied OF a being at the fact level. The table a
// lexicon ships (kin-lexicon.json's rel/end/sex) is the CACHE of this reading, not its source — the test re-derives it from the glosses.
const low = (s) => String(s ?? "").toLowerCase();
const w = (r) => low(r?.lemma ?? r?.form);

const FEMALE = new Set(["female", "woman", "girl"]), MALE = new Set(["male", "man", "boy"]);
const SPOUSE = new Set(["spouse", "husband", "wife", "married", "marry"]);
const SIBLING = new Set(["sibling", "brother", "sister"]);
const PARENT = new Set(["parent"]), CHILD = new Set(["offspring", "child", "son", "daughter"]);

/** deriveKinRule(term, gloss, { rowsOf, giver, lang }) -> { term, rel, end, sex, giver, lang, witness } or { gap, why, sex? }. */
export function deriveKinRule(term, gloss, { rowsOf, giver = "wiktionary-en", lang = "eng" } = {}) {
  const rows = (rowsOf(gloss) ?? []).filter((r) => r?.upos !== "PUNCT");
  if (!rows.length) return { gap: "unreadable_gloss", why: `the reader produced no rows for the gloss of \u201c${term}\u201d` };
  const has = (set) => rows.find((r) => set.has(w(r)));
  let sex = null;
  if (has(FEMALE)) sex = "female"; else if (has(MALE)) sex = "male";
  else if (rows.find((r) => /Fem/.test(String(r?.feats ?? "")))) sex = "female";
  else if (rows.find((r) => /Masc/.test(String(r?.feats ?? "")))) sex = "male";
  let rel = null, end = null;
  if (has(SPOUSE)) { rel = "spouse_of"; }
  else if (has(SIBLING)) { rel = "sibling_of"; }
  else if (has(PARENT)) { rel = "parent_of"; end = "a"; }
  else if (has(CHILD)) { rel = "parent_of"; end = "b"; }
  if (!rel) return { gap: "gloss_does_not_state_relation", why: `nothing in the gloss of \u201c${term}\u201d names a kin relation i know`, sex };
  return { term: low(term), rel, end, sex, giver, lang, witness: String(gloss ?? "").slice(0, 200) };
}
