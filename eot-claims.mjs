// native/chat/eot-claims.mjs — THE ONE WAY THE CHAT'S REASONING READS A CLAIM: EOT with WHO written in (owner 2026-12-05: "ensure we are bringing
// everything to referentId EOT for its reasoning"). Every role holds an ADDRESS, never a spelling: a referent (the address of the first place that being was
// mentioned, the same after the thread is folded again), "event:<pred>" or "quality:<lemma>" where the role is no being. `says` keeps the words, for
// showing and for prompts only. A mention nothing ties to a being gets its own address and equals nothing; that it is unbound is said (`unbound`).
// NOMINATIONS, declared: the thread's same-head edge ("a horse", later "the horse") is taken as one being. In text that is not part of the thread (a
// question, a model's sentence), a noun with the head of exactly one told being, or a pronoun that stood for exactly one, is nominated as it.
import { createHash } from "node:crypto";
import { toEot } from "../kernel/eot-rich.js";
import { invertedCondition } from "../adapters/text/inverted-condition.js";

const low = (w) => String(w ?? "").toLowerCase();
const sha = (x) => createHash("sha256").update(x).digest("hex").slice(0, 12);
const NOMINAL = new Set(["NOUN", "PROPN", "PRON"]);

/** the word of whose it is: the possessor a noun carries in its own sentence ("Anna's brother" -> anna), a pronoun given as the being it stands for */
const ownerOf = (rows, x, stands = () => null) => { const o = rows.find((y) => y.head === x.id && String(y.deprel).startsWith("nmod:poss")); return o ? low((o.upos === "PRON" && stands(o)) || o.lemma) : ""; };

/** beings(parse, cast) -> { at(order, row), byHead(word, owner), allByHead, byPronoun, head(address) } */
export function beings(parse, cast) {
  const up = new Map(), top = (r) => (up.has(r) ? top(up.get(r)) : r);
  for (const e of cast?.edges ?? []) if (e.type === "same-head" && top(e.a) !== top(e.b)) up.set(top(e.b), top(e.a));
  const seen = [...parse].sort((a, b) => a.order - b.order), ref = (p, x) => cast?.mentionOf?.[`${p.order}.${x.id}`];
  const headOfRef = new Map(); for (const p of seen) for (const x of p.rows) { const r = ref(p, x); if (r && x.upos !== "PRON" && NOMINAL.has(x.upos) && !headOfRef.has(top(r))) headOfRef.set(top(r), low(x.lemma)); }
  const stands = (p) => (o) => { const r = ref(p, o); return r ? headOfRef.get(top(r)) : null; };
  // WHOSE TELLS BEINGS APART: where one being as the thread holds it is said to be owned by two different owners ("Anna's brother", "Ben's brother"), it is
  // two beings; a mention of it that says no owner could be either, and is given to neither.
  const owners = new Map(); for (const p of seen) for (const x of p.rows) { const r = ref(p, x); if (!r || !NOMINAL.has(x.upos) || x.upos === "PRON") continue; const o = ownerOf(p.rows, x, stands(p)); if (o) (owners.get(top(r)) ?? owners.set(top(r), new Set()).get(top(r))).add(o); }
  const address = new Map(), head = new Map(), whose = new Map(), byHead = new Map(), byPronoun = new Map(), placed = new Map();
  const add = (m, k, v) => (m.get(k) ?? m.set(k, new Set()).get(k)).add(v);
  // the thread marks every word of a mention ("the", "farmer"); a being is addressed and named by its noun or pronoun only
  for (const p of seen) for (const x of p.rows) {
    const r = ref(p, x); if (!r || !NOMINAL.has(x.upos)) continue;
    const t = top(r), split = (owners.get(t)?.size ?? 0) > 1, o = x.upos === "PRON" ? "" : ownerOf(p.rows, x, stands(p));
    if (split && !o) continue;
    const key = split ? `${t}|${o}` : t; if (!address.has(key)) address.set(key, `ref:${sha(p.text)}:${x.id}`);
    const a = address.get(key); placed.set(`${p.order}.${x.id}`, a);
    if (x.upos !== "PRON") { if (!head.has(a)) head.set(a, low(x.lemma)); if (o) whose.set(a, o); add(byHead, low(x.lemma), a); } else add(byPronoun, low(x.lemma), a);
  }
  const only = (s) => (s?.length === 1 ? s[0] : null);
  // by head word, for text outside the thread: where any candidate has an owner, a named owner must be that one
  const candidates = (w, o = "") => { const all = [...(byHead.get(low(w)) ?? [])]; return o && all.some((a) => whose.has(a)) ? all.filter((a) => whose.get(a) === o) : all; };
  return { at: (order, row) => placed.get(`${order}.${row}`) ?? null, byHead: (w, o) => only(candidates(w, o)), allByHead: (w) => candidates(w), byPronoun: (w) => only([...(byPronoun.get(low(w)) ?? [])]), head: (a) => head.get(a) ?? null };
}

// the words a gate may count as bringing something new: not pronouns ("I", "she": who they stand for is in the referents) nor adverbs ("so", "then"), which
// held back nearly every reply (seen 2026-12-05 in the chat's own log); a time or place word added as a noun is still counted
const CONTENT = new Set(["NOUN", "PROPN", "VERB", "ADJ", "NUM"]);
/** the beings most of these claims are about, most often first */
export const mostly = (claims, keep = 3) => { const n = new Map(); for (const c of claims) for (const r of c.refs ?? []) if (r.startsWith("ref:")) n.set(r, (n.get(r) ?? 0) + 1); return [...n].sort((a, b) => b[1] - a[1]).slice(0, keep).map(([r]) => r); };
/** claims(clausesOf, who, { rows, text, order }) -> the clauses. order null: text outside the thread, its beings nominated */
export function claims(clausesOf, who, { rows, text, order = null }) {
  if (!rows?.length) return [];
  const tokens = rows.map((x) => ({ ...x, xpos: "_", feats: x.feats ?? "_", deps: "_", misc: "_" }));
  const rec = toEot({ tokens, lines: [], comments: [], multi: [], empty: [], sentId: null, text }, { language: "eng" });
  const unbound = new Set();
  for (const x of tokens) {
    const n = rec.meaning.nodes.find((m) => m.key === rec.surface.keyOfId[x.id]); if (!n || !NOMINAL.has(n.upos)) continue;
    let a = order === null ? (n.upos === "PRON" ? who.byPronoun(n.lemma) : who.byHead(n.lemma, ownerOf(tokens, x, (o) => who.head(who.byPronoun(o.lemma))))) : who.at(order, x.id);
    if (!a) { a = `mention:${sha(text)}:${x.id}`; if (n.upos === "PRON") unbound.add(a); }
    n.referent = a;
  }
  return clausesOf(rec.meaning, "eng").map((c) => {
    const node = new Map(c.meaning.nodes.map((n) => [n.key, n])), root = c.meaning.arcs.find((a) => !a.from).to;
    const held = (n) => n.referent ?? (n.upos === "VERB" || n.upos === "AUX" ? `event:${low(n.lemma)}` : `quality:${low(n.lemma)}`);
    const core = c.meaning.arcs.filter((a) => a.from === root && a.panini);
    const refs = [...new Set(c.meaning.nodes.map((n) => n.referent).filter(Boolean))];
    // a being's own word, where a pronoun stood for it
    const said = (n) => (n.upos === "PRON" && who.head(n.referent) ? who.head(n.referent) : n.lemma);
    // EVERY PARTICIPANT, not one per role: `roles` and `says` keep one address a role, so two in one role, the second of a coordinated pair ("Dana and Omar") and
    // a role the reader holds as contested are said here
    const withCoordinated = (k) => [k, ...c.meaning.arcs.filter((a) => a.from === k && String(a.rel).split(":")[0] === "conj").flatMap((a) => withCoordinated(a.to))];
    const participants = core.flatMap((a) => withCoordinated(a.to).map((k) => ({ role: a.panini, ref: held(node.get(k)), says: said(node.get(k)), ...(a.karakaContested ? { contested: [...a.karakaContested] } : {}) })));
    return { participants, gaps: c.gaps ?? [], pred: node.get(root).lemma, deny: c.polarity === "deny", asserted: c.asserted && !invertedCondition(tokens.find((x) => rec.surface.keyOfId[x.id] === root)?.id, tokens), relation: c.relation, sentence: text, hetu: core.some((a) => a.panini === "hetu"),
      roles: Object.fromEntries(core.map((a) => [a.panini, held(node.get(a.to))])), says: Object.fromEntries(core.map((a) => [a.panini, said(node.get(a.to))])),
      eventRoles: core.filter((a) => !node.get(a.to).referent && node.get(a.to).upos === "VERB").map((a) => a.panini),
      refs, unbound: refs.filter((r) => unbound.has(r)),
      words: c.meaning.nodes.filter((n) => CONTENT.has(n.upos)).map(said).filter(Boolean),
      open: c.meaning.nodes.filter((n) => n.upos === "NOUN" || n.upos === "ADV").map((n) => n.lemma),
      names: c.meaning.nodes.filter((n) => n.upos === "PROPN").map((n) => n.lemma),
      adj: c.meaning.nodes.filter((n) => n.upos === "ADJ").map((n) => n.lemma) };
  });
}
