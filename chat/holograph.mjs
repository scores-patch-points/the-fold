// native/chat/holograph.mjs — THE DIFFERENCE BETWEEN TWO MODELS IS THE DIFFERENCE BETWEEN WHAT THEIR WORDS MEANT ONCE INGESTED (the owner, 2026-12-11: "we need the difference to be holographical, the belief structure not just the
// content"; "words are not important, its ingested meaning"). Nothing here counts words, compares strings of a reply, or asks a model whether two texts agree.
//
// Each model's replies are read INTO its own thread as that model's words (thread.say(text, { given })): the sentences enter the fold as the MODEL'S, kept apart from what the person told. The fold then holds, for that side:
//   frames       what was said to happen: the action, its polarity, and the entities that fill its roles (the agent, the patient, the place), with a pronoun replaced by the entity the thread BOUND it to
//   bindings     who each "she" and "he" in the model's sentences was taken to be (and whether it stayed open), and "I" and "you" by the standpoint of whoever spoke (the person's "I" is the person; the model's "I" is the model)
//   entities     the beings the frames mention, and which of them only the model brought
// `holographOf(thread)` projects that, and `diffOf` lays two projections against each other: entities each introduced, claims each holds that the other does not, claims OPPOSED (the same action about the same thing with the
// polarity turned over, the roles exchanged, or another filler of the same role), the bindings that came out differently, and where each side's claims stand to the person's told record (restates, denies, reverses, differs,
// unstated, world). The person's own told sentences are the shared ground; everything compared is what a model added to it.
//
// THE JUDGING IS PENELOPE'S (penelope-judge.mjs): whether two claims are the same, not the same, imply one another, or cannot be told is her `sameness` over the ties janus offers and what the person has accepted. This file asks; it does not decide.
// What Penelope does not judge is shown as a NOMINATION, never as a verdict: the same two beings exchanged under one predicate, or another filler of the same role. Her declared limits show through (a converse is not judged; two different
// names are open, not different), and the page says so.
// What would prove it wrong: two replies that mean the same in different words and are listed as different claims; a pronoun bound to another entity on the two sides and not listed; a claim listed as opposed whose frames
// share no entity.
// KNOWN GAP (reported, not patched here): a frame's action is the reader's lemma, and the chat's English reader (Stanza, its GUM lemmatiser) files "lives" under "life". It does so on every side, so a comparison between sides is not skewed by it, but
// "lives" and "live" are not matched with each other.

import { featsOf } from "../../Zenodotus/native/adapters/text/gender-from-corpus.js";
import { claimOfFrame } from "./penelope-judge.mjs";

const MODEL = "the model", PERSON = "the person";
const low = (s) => String(s ?? "").toLowerCase();

/** project a thread's folded belief structure: { frames, bindings, entities: { told, model } } — read-only; the thread is not changed */
export function holographOf(th) {
  const S = th.engine?.S ?? {}, EN = th.engine?.EN ?? {}, prov = th.provenance?.() ?? {}, binds = th.bindings?.() ?? [];
  const bound = new Map(binds.map((b) => [`${b.order}|${low(b.form)}`, b]));
  const personOf = (order, form) => { const row = (S.rowsOf?.get?.(order)?.rows ?? []).find((r) => r.upos === "PRON" && low(r.form) === low(form)); return row ? featsOf(row.feats).Person ?? null : null; };
  const speaker = (order) => (prov[order] ? MODEL : PERSON), other = (order) => (prov[order] ? PERSON : MODEL);
  const whoOf = (f, r) => {
    if (r.pron) {
      const p = personOf(f.order, r.form);
      if (p === "1") return speaker(f.order);            // "I": whoever is speaking
      if (p === "2") return other(f.order);              // "you": the other one
      const b = bound.get(`${f.order}|${low(r.form)}`); return b?.chat ? low(b.chat) : "?";
    }
    return low((r.names ?? [])[0] ?? r.head ?? r.form);
  };
  // a role filled by what is itself an action of the same sentence ("ready to help": help) is an act, not a being: it is kept in the frame, marked, and never counted as an entity
  const actionsAt = new Map(); for (const f of S.frames ?? []) { if (!actionsAt.has(f.order)) actionsAt.set(f.order, new Set()); actionsAt.get(f.order).add(low(f.form)); }
  // a frame that binds nothing to nothing ("Hello", an interjection) says nothing about anything: it is not a claim and is not projected
  const frames = (S.frames ?? []).filter((f) => (f.roles ?? []).length).map((f) => ({
    order: f.order, by: prov[f.order] ?? PERSON, kriya: f.kriya, form: f.form, neg: !!f.neg,
    roles: (f.roles ?? []).map((r) => { const who = whoOf(f, r); return { label: r.label, en: EN[r.label] ?? r.label, who, name: (r.names ?? []).length > 0 || who === MODEL || who === PERSON, which: (r.poss ?? []).join(" "), ...(actionsAt.get(f.order)?.has(who) ? { act: true } : {}) }; }),
  }));
  const told = frames.filter((f) => f.by === PERSON), made = frames.filter((f) => f.by !== PERSON);
  const SPEAKERS = new Set([MODEL, PERSON, "?"]), ents = (fs) => new Set(fs.flatMap((f) => f.roles.filter((r) => !r.act).map((r) => r.who)).filter((w) => !SPEAKERS.has(w)));
  const toldEnts = ents(told), modelEnts = ents(made);
  return {
    frames, told, made,
    entities: { told: [...toldEnts], model: [...modelEnts].filter((e) => !toldEnts.has(e)) },
    bindings: binds.filter((b) => prov[b.order]).map((b) => ({ order: b.order, form: b.form, chat: b.chat ?? null, open: !!b.open, via: b.via ?? null })),
  };
}

const keyOf = (f) => [f.kriya, f.neg ? "not" : "", ...f.roles.map((r) => `${r.label}:${r.who}`).sort()].join("|");
const SPEAKERS = new Set([MODEL, PERSON, "?"]);
const beings = (f) => f.roles.filter((r) => !r.act).map((r) => r.who).filter((w) => !SPEAKERS.has(w));
const roleOf = (f, label) => f.roles.find((r) => r.label === label)?.who ?? null;
/** a frame with a plain oblique ("taller than Ben") holds of many things at once: another filler is more information, never a different answer */
const multi = (f) => f.roles.some((r) => r.label === "kāraka");

/** a STRUCTURAL nomination, never a verdict (Penelope judges; she says "cannot tell" here): the same two beings exchanged under one predicate and polarity, or another filler of one role for the same agent. Or null. */
export function nominate(f, base) {
  for (const t of base) {
    if (t.kriya === f.kriya && t.neg === f.neg && keyOf(t) !== keyOf(f) && [...beings(t)].sort().join("|") === [...beings(f)].sort().join("|") && beings(f).length > 1) return { how: "roles exchanged", with: t };
    if (t.kriya === f.kriya && t.neg === f.neg && !multi(t) && !multi(f) && roleOf(f, "kartṛ") !== null && roleOf(f, "kartṛ") === roleOf(t, "kartṛ") && f.roles.some((r) => r.label !== "kartṛ" && roleOf(t, r.label) !== null && roleOf(t, r.label) !== r.who)) return { how: "another filler of the same role", with: t };
  }
  return null;
}

/** the kinds Penelope's verdicts are named under on the screen */
export const KINDS = Object.freeze(["restates", "restates_if", "against", "implies", "unstated", "world"]);
export const LINTED_KINDS = Object.freeze(["restates", "restates_if", "against", "implies"]);   // claims that rest on the told record; the rest is split below
const COUNT0 = () => Object.fromEntries(KINDS.map((k) => [k, 0]));

/**
 * judgeFrame(f, base, judge) → { kind, with, why, conditions, offered, nomination }: Penelope's verdict on one frame against the told frames it shares a being with.
 *   restates    same, every slot meets (with no tie waiting on the person)
 *   restates_if same, if the person accepts a tie janus offers (the ids are in `offered`)
 *   against     not same: a denial, the same two exchanged between kartṛ and karman, or an opposite
 *   implies     one claim implies the other, one way (natural logic: a narrower word in a plain affirmed slot)
 *   unstated    shares a being with what was told, and Penelope cannot tell (her default; never wrong)
 *   world       shares none: the model's own knowledge, not checked
 */
/** the two words an offered tie is between: the id names its synset ("meaning:buy:wordnet:buy, purchase"), and the words that are in it AND in the two frames are the pair: [the one in the told frame, the one in the model's] */
const wordsOfId = (id) => String(id).split(":").slice(3).join(":").split(",").map((w) => w.trim().toLowerCase());
const wordsOf = (f) => new Set([low(f.kriya), ...f.roles.filter((r) => !r.act).map((r) => low(r.who))]);
function tiePairs(f, t, ids) {
  if (!t) return []; const fw = wordsOf(f), tw = wordsOf(t);
  return (ids ?? []).map((id) => { const ws = wordsOfId(id), a = [...tw].find((w) => ws.includes(w) && !fw.has(w)) ?? [...tw].find((w) => ws.includes(w)), b = [...fw].find((w) => ws.includes(w) && w !== a); return a && b ? { id, a, b, claim: sayFrame(f) } : null; }).filter(Boolean);
}
export function judgeFrame(f, base, judge) {
  const mine = claimOfFrame(f), shared = base.filter((t) => beings(t).some((w) => beings(f).includes(w)));
  const votes = shared.map((t) => ({ t, v: judge.judge([mine], [claimOfFrame(t)]) }));
  const pick = (fn) => votes.find(fn);
  const sameNow = pick((x) => x.v.v === "same" && !x.v.conditions?.length), sameIf = pick((x) => x.v.v === "same"), against = pick((x) => x.v.v === "not same"), implies = pick((x) => x.v.entails);
  const nomination = nominate(f, base);
  const out = (kind, x) => ({ kind, with: x?.t ?? null, why: x?.v.why ?? null, conditions: x?.v.conditions ?? [], offered: x?.v.offered ?? [], ties: tiePairs(f, x?.t, x?.v.offered), entails: x?.v.entails ?? null, nomination: kind === "unstated" || kind === "world" ? nomination : null });
  if (sameNow) return out("restates", sameNow);
  if (sameIf) return out("restates_if", sameIf);
  if (against) return out("against", against);
  if (implies) return out("implies", implies);
  return shared.length ? out("unstated", votes[0]) : out("world", null);
}

/** where each of the model's frames stands to the person's told record, by Penelope's judge: { counts, list: [{ f, kind, with, why, conditions, offered, nomination }] } */
export async function standingOf(H, judge) {
  await judge.prepare(H.made, H.told);
  const counts = COUNT0(), list = H.made.map((f) => { const r = judgeFrame(f, H.told, judge); counts[r.kind]++; return { f, ...r }; });
  return { counts, list };
}
/** the ONTOLOGY the owner asked for (2026-12-11): what one arm added, split by how far it rests on the told record.
 *   linted      rests on what the person told (a restate, a restate-if, an against, an implies) — the meaningful content
 *   open        shares a being with what was told but Penelope cannot tell (unstated) — kept, but not counted as content (it is the model correctly declining to commit)
 *   spitballing about nothing the person told (world) — the model's own unchecked knowledge, tagged and dropped from the comparison */
export async function partitionOf(H, judge) {
  const st = await standingOf(H, judge);
  const of = (kinds) => st.list.filter((x) => kinds.includes(x.kind)).map((x) => x.f);
  return {
    linted: of(LINTED_KINDS), open: of(["unstated"]), spitballing: of(["world"]),
    counts: { linted: st.counts.restates + st.counts.restates_if + st.counts.against + st.counts.implies, open: st.counts.unstated, spitballing: st.counts.world },
  };
}

/** a frame said in the way the screen shows it: the action and what fills each role */
export const sayFrame = (f) => `${f.neg ? "not " : ""}${f.form}  [${f.roles.map((r) => `${r.en}: ${r.who}`).join("; ")}]`;

/**
 * diffOf(HA, HB, judge) → the holographic difference between two sides (async: Penelope judges each pair of claims):
 *   entities   { onlyA, onlyB, both }   the beings only that side's model brought
 *   claims     { both, onlyA, onlyB, opposed: [{ a, b, how }], nominated: [{ a, b, how }] }   both: Penelope says SAME (a tie still waiting on the person counts, and is listed under `conditional`); opposed: NOT SAME;
 *              nominated: structure only, Penelope cannot tell
 *   bindings   { onlyA, onlyB, open }   who each pronoun in the model's sentences was bound to
 *   standing   [countsA, countsB]       where each side's claims stand to the told record
 */
export async function diffOf(HA, HB, judge) {
  const set3 = (xs, ys) => ({ onlyA: xs.filter((x) => !ys.includes(x)), onlyB: ys.filter((y) => !xs.includes(y)), both: xs.filter((x) => ys.includes(x)) });
  await judge.prepare(HA.made, HB.made);
  const both = [], conditional = [], opposed = [], nominated = []; const metA = new Set(), metB = new Set();
  HA.made.forEach((a, i) => HB.made.forEach((b, j) => {
    const v = judge.judge([claimOfFrame(a)], [claimOfFrame(b)]);
    if (v.v === "same") { metA.add(i); metB.add(j); (v.conditions?.length ? conditional : both).push({ a: sayFrame(a), b: sayFrame(b), if: v.conditions ?? [], offered: v.offered ?? [] }); }
    else if (v.v === "not same") opposed.push({ a: sayFrame(a), b: sayFrame(b), how: v.why ?? "not same" });
    else { const n = nominate(a, [b]); if (n) nominated.push({ a: sayFrame(a), b: sayFrame(b), how: n.how }); }
  }));
  const pair = (b) => `${low(b.form)} → ${b.chat ? low(b.chat) : "(open)"}`, pa = [...new Set(HA.bindings.map(pair))], pb = [...new Set(HB.bindings.map(pair))];
  const [sa, sb] = [await standingOf(HA, judge), await standingOf(HB, judge)];
  return {
    entities: set3(HA.entities.model, HB.entities.model),
    claims: { both: both.length, conditional, onlyA: HA.made.length - metA.size, onlyB: HB.made.length - metB.size, opposed, nominated },
    bindings: { onlyA: pa.filter((x) => !pb.includes(x)), onlyB: pb.filter((x) => !pa.includes(x)), open: [HA.bindings.filter((b) => b.open || !b.chat).length, HB.bindings.filter((b) => b.open || !b.chat).length] },
    standing: [sa.counts, sb.counts],
  };
}

/** what each side believes about each entity beyond what the person told: { entity: [ [claims of side 0], [claims of side 1], … ] } — the belief structure by entity, for the screen */
export function byEntity(Hs) {
  const table = new Map();
  Hs.forEach((H, i) => { for (const f of H.made) for (const who of new Set(f.roles.filter((r) => !r.act).map((r) => r.who))) { if (who === "?" || who === MODEL || who === PERSON) continue; if (!table.has(who)) table.set(who, Hs.map(() => [])); const row = table.get(who)[i], say = sayFrame(f); if (!row.includes(say)) row.push(say); } });
  return Object.fromEntries([...table].sort(([a], [b]) => (a < b ? -1 : 1)));
}
