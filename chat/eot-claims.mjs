// native/chat/eot-claims.mjs — THE ONE WAY THE CHAT'S REASONING READS A CLAIM: EOT with WHO written in (owner 2026-12-05: "ensure we are bringing
// everything to referentId EOT for its reasoning"). Every role holds an ADDRESS, never a spelling: a referent (the address of the first place that being was
// mentioned, the same after the thread is folded again), "event:<pred>" or "quality:<lemma>" where the role is no being. `says` keeps the words, for
// showing and for prompts only. A mention nothing ties to a being gets its own address and equals nothing; that it is unbound is said (`unbound`).
// NOMINATIONS, declared: the thread's same-head edge ("a horse", later "the horse") is taken as one being. In text that is not part of the thread (a
// question, a model's sentence), a noun with the head of exactly one told being, or a pronoun that stood for exactly one, is nominated as it.
import { createHash } from "node:crypto";
import { byForm } from "./verb-forms.mjs";
import { toEot } from "../../Zenodotus/native/kernel/eot-rich.js";
import { invertedCondition, helperReadAsMain } from "../../Zenodotus/native/adapters/text/inverted-condition.js";
import { mereologyBuilder, alignRows } from "../../Zenodotus/native/adapters/text/text-mereology.mjs";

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
// ONE ROAD FOR WHO TOOK PART (2026-12-07): the holograph tree (text-mereology) knows that a relative word is the thing its clause hangs on, that a cleft fills the
// clause's missing role, and who does an open complement ("tried to paint"). A claim asks the tree's frames for these, so the two cannot disagree about them.
const HANGS = new Set(["acl", "csubj"]);                                                   // the relations a relative or cleft clause hangs by
const NOT_ITS_OWN_WORDS = new Set(["conj", "cc", "acl", "csubj", "parataxis", "punct"]);   // as the tree's own phrase: a participant's words are not its partner's, nor its relative clause
const baseRel = (r) => String(r?.deprel ?? "").split(":")[0];

/** tree(rows, text) -> { frame(verbRowId) -> [{ role, id }], at(rowId) -> [start, end] in `text` of the participant's own words, or null where they were not found } */
function tree(rows, text) {
  const sentence = { order: 0, rows }, whole = mereologyBuilder(text); whole.add(sentence);
  const m = whole.finish(), node = new Map(m.nodes.map((n) => [n.id, n]));
  const rowId = (id) => { const n = node.get(id), tok = n?.level === "token" ? n : node.get(n?.head); return tok ? Number(tok.id.slice(tok.id.indexOf(".t") + 2)) : null; };
  const frames = new Map(m.frames.map((f) => [rowId(f.node), Object.entries(f.roles).flatMap(([role, ids]) => ids.map((id) => ({ role, id: rowId(id) })))]));
  const { spans } = alignRows(text, [sentence]);
  const at = (id) => {
    if (!spans.has(`0:${id}`)) return null;
    let from = Infinity, to = -Infinity; const seen = new Set(), todo = [id];
    while (todo.length) { const i = todo.pop(); if (seen.has(i)) continue; seen.add(i); const s = spans.get(`0:${i}`); if (s) { from = Math.min(from, s[0]); to = Math.max(to, s[1]); } for (const k of rows) if (k.head === i && !NOT_ITS_OWN_WORDS.has(baseRel(k))) todo.push(k.id); }
    return [from, to];
  };
  return { frame: (id) => frames.get(id) ?? [], at };
}

/** claims(clausesOf, who, { rows, text, order }) -> the clauses. order null: text outside the thread, its beings nominated */
export function claims(clausesOf, who, { rows, text, order = null }) {
  if (!rows?.length) return [];
  const tokens = rows.map((x) => ({ ...byForm(x), xpos: "_", feats: x.feats ?? "_", deps: "_", misc: "_" }));
  const rec = toEot({ tokens, lines: [], comments: [], multi: [], empty: [], sentId: null, text }, { language: "eng" });
  const unbound = new Set();
  for (const x of tokens) {
    const n = rec.meaning.nodes.find((m) => m.key === rec.surface.keyOfId[x.id]); if (!n || !NOMINAL.has(n.upos)) continue;
    let a = order === null ? (n.upos === "PRON" ? who.byPronoun(n.lemma) : who.byHead(n.lemma, ownerOf(tokens, x, (o) => who.head(who.byPronoun(o.lemma))))) : who.at(order, x.id);
    // "I", "me", "my" in what a person types are one being, whichever sentence: the one speaking. "you" is the one spoken to.
    const person = n.upos === "PRON" && x.feats ? String(x.feats).split("|") : [];
    if (person.includes("Person=1") && !person.includes("Number=Plur")) a = "ref:speaker";
    else if (person.includes("Person=2")) a = "ref:addressee";
    if (!a) { a = `mention:${sha(text)}:${x.id}`; if (n.upos === "PRON") unbound.add(a); }
    n.referent = a;
  }
  const holograph = tree(tokens, text), everyNode = new Map(rec.meaning.nodes.map((n) => [n.key, n])), idOf = new Map(tokens.map((x) => [rec.surface.keyOfId[x.id], x.id])), rowAt = new Map(tokens.map((x) => [x.id, x]));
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
    const direct = core.flatMap((a) => withCoordinated(a.to).map((k) => ({ role: a.panini, id: idOf.get(k), contested: a.karakaContested })));
    const rootId = idOf.get(root), verb = rowAt.get(rootId), host = verb && HANGS.has(baseRel(verb)) ? verb.head : null;
    const framed = holograph.frame(rootId), has = (list, p) => list.some((q) => q.role === p.role && q.id === p.id);
    // the relative word gives way to the thing it stands for, where the tree put that thing in its role
    const stoodFor = direct.filter((p) => host !== null && rowAt.get(p.id)?.upos === "PRON" && !has(framed, p) && has(framed, { role: p.role, id: host }));
    const added = framed.filter((p) => !has(direct, p)).map((p) => ({ ...p, contested: rowAt.get(p.id)?.karakaContested }));
    const taking = [...direct.filter((p) => !stoodFor.includes(p)), ...added].map((p) => ({ ...p, node: everyNode.get(rec.surface.keyOfId[p.id]) })).filter((p) => p.node);
    const participants = taking.map((p) => ({ role: p.role, ref: held(p.node), says: said(p.node), at: holograph.at(p.id), ...(p.contested ? { contested: [...p.contested] } : {}) }));
    // A CLAUSE HAS ONE DIRECT OBJECT. Where the parser gave it two ("lent Theo the tent" read with both as objects), the one that is a name is who it went to.
    const patients = taking.map((p, i) => ({ p, i })).filter(({ p }) => p.role === "karman" && baseRel(rowAt.get(p.id)) === "obj");
    const recipient = patients.length === 2 && patients.filter(({ p }) => rowAt.get(p.id)?.upos === "PROPN").length === 1 ? patients.find(({ p }) => rowAt.get(p.id)?.upos === "PROPN") : null;
    if (recipient) participants[recipient.i] = { ...participants[recipient.i], role: "sampradāna" };
    // `roles` and `says` keep one address a role: filled from the tree where the clause itself had none, or had only the relative word
    const filled = [...new Set(added.map((p) => p.role))].filter((role) => !core.some((a) => a.panini === role && !stoodFor.some((s) => s.role === role && s.id === idOf.get(a.to))));
    const fill = (of) => Object.fromEntries(filled.map((role) => { const p = taking.find((q) => q.role === role); return [role, of(p.node)]; }));
    return { participants, gaps: [...(c.gaps ?? []), ...(helperReadAsMain(idOf.get(root), tokens) ? [{ gap: "helper_read_as_main_verb" }] : [])], pred: node.get(root).lemma, deny: c.polarity === "deny", asserted: c.asserted && !invertedCondition(tokens.find((x) => rec.surface.keyOfId[x.id] === root)?.id, tokens), relation: c.relation, sentence: text, hetu: core.some((a) => a.panini === "hetu"),
      roles: { ...Object.fromEntries(core.map((a) => [a.panini, held(node.get(a.to))])), ...fill(held) }, says: { ...Object.fromEntries(core.map((a) => [a.panini, said(node.get(a.to))])), ...fill(said) },
      eventRoles: core.filter((a) => !node.get(a.to).referent && node.get(a.to).upos === "VERB").map((a) => a.panini),
      refs, unbound: refs.filter((r) => unbound.has(r)),
      words: c.meaning.nodes.filter((n) => CONTENT.has(n.upos)).map(said).filter(Boolean),
      open: c.meaning.nodes.filter((n) => n.upos === "NOUN" || n.upos === "ADV").map((n) => n.lemma),
      names: c.meaning.nodes.filter((n) => n.upos === "PROPN").map((n) => n.lemma),
      adj: c.meaning.nodes.filter((n) => n.upos === "ADJ").map((n) => n.lemma) };
  });
}
