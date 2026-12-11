// chat/reconcile.mjs — A CORRECTION IS NOT JUST RECORDED: it must make the lower levels RE-LOOK-UP and RE-JUDGE until they converge. For-whom records
// are not a pile; a newer say (the person, or the model's conscious claim) is WORKED IN against what is held, and the outcome is one of four states:
//   absorbed     the correction restates what is already held (the re-lookup finds it) — nothing new, converge at once
//   whom_change  the newer whom contradicts a held fact — the old fact is superseded and the judgments that rested on it are re-run
//   added        the correction is about a being no held fact touches — a new entry, looked up as given
//   rejected     the correction fails its own control (no giver/witness; or a negation that does not scope the fact it says it refutes)
import { createHash } from "node:crypto";
const low = (s) => String(s ?? "").toLowerCase();
const ends = (f) => [low(f.a), low(f.b)].sort().join("\u0000");

/** reconcile({ held, correction, opposite }) -> { state, ... }. `opposite(predA, predB)` says whether two relation words are opposites (WordNet): buy/sell, taller-not. */
export function reconcile({ held = [], correction = {}, opposite = null } = {}) {
  const c = correction;
  if (!c.giver || !c.witness) return { state: "rejected", why: "no giver or no witness: a fact is not taken by itself" };
  const base = { rel: low(c.rel), a: low(c.a), b: c.b == null ? null : low(c.b), neg: !!c.neg, giver: c.giver, witness: c.witness };
  // control: a bare negation must SCOPE the same fact — an opposite rel on the same ends, or the same rel flipped; else it refutes nothing it names
  const same = held.filter((f) => f.rel === base.rel && ends(f) === ends(base));
  const opp = held.filter((f) => f.a !== null && base.b != null && ends(f) === ends(base) && opposite && opposite(f.rel, base.rel));
  if (base.neg) {
    const targets = [...same, ...opp];
    if (!targets.length) return { state: "rejected", why: "the negation does not scope any fact it names", id: hash(c) };
    return { state: "whom_change", superseded: targets, now: c, base };
  }
  const identical = same.find((f) => !!f.neg === base.neg);
  if (identical) return { state: "absorbed", restates: identical };
  if (opp.length) return { state: "whom_change", superseded: opp, now: c, base, via: "opposite" };
  return { state: "added", base };
}
const hash = (x) => createHash("sha256").update(JSON.stringify(x)).digest("hex").slice(0, 16);
