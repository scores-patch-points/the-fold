// native/chat/penelope-judge.mjs — SAME, NOT SAME, OR CANNOT TELL, FOR SOMEONE: Penelope's judge, handed claims the reader marked off and the ties janus offers. (The owner, 2026-12-11: "remember the tasks that janus has and penelope has and the
// different maths".) This file is an ADAPTER and decides nothing:
//
//   janus offers        what may tie two words (organs/word-ties.mjs `slot`): SAME, SAME-IF with an id a person can accept or refuse, KIND narrower or broader, OPPOSITE, OPEN. It judges no passage and holds nothing. Its givers here: WordNet 3.0
//                       (the local zip). The Wiktionary giver is not wired in this adapter, and the gap is named.
//   the asker           who the verdict is FOR (penelope organs/asker.mjs): what that person has accepted or refused is `meaning_choice` testimony on a pharos log of their own, read through an assumption-based TMS. By default the person has said
//                       nothing, so a tie that janus only OFFERS makes a "same (if …)", never a "same".
//   penelope sameness   (organs/sameness.mjs, natural logic after MacCartney & Manning 2007) judges slot by slot, predicate and kāraka fillers, polarity: same, not same (a denial, the same two exchanged between kartṛ and karman, an opposite), implies
//                       (one claim each side, narrower words in plain affirmed slots), or cannot tell. "Cannot tell" is the default and is never wrong.
// What this adapter adds, and nothing more: it writes a frame the engine read as the claim shape Penelope takes ({ pred, polarity, roles: kāraka → { word, name, which } }); it asks WordNet for the pairs about to be judged, once, in one batch, and caches
// them (a call costs about 2.7 s); and it keeps one pharos log per session for the person's acceptances.
//
// THE DECLARED LIMITS, Penelope's own (sameness.mjs: "the rules are declared … not yet per person: opposites, kind-of ties, converses and the role rules"): a converse is only judged where `relate` says so, and none is supplied; two NAMES that differ are
// OPEN, not different (a person can live in two places: Penelope does not say "differs"); a predicate whose object the reader gave one kāraka and a synonym's another ("lives in Rome": adhikaraṇa; "resides in Rome": karman) does not meet slot by slot.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const home = (env, sibling) => (process.env[env] ? path.resolve(process.env[env]) : path.resolve(HERE, "..", "..", sibling));
const imp = (...p) => import(pathToFileURL(path.join(...p)).href);
const PERSON = "the person";

let loaded = null;
const load = () => (loaded ??= (async () => {
  const pharos = home("PHAROS_HOME", "pharos"), pen = home("PENELOPE_HOME", "penelope"), jan = home("JANUS_HOME", "janus");
  const [P, S, A, T] = await Promise.all([imp(pharos, "lib", "pharos.mjs"), imp(pen, "organs", "sameness.mjs"), imp(pen, "organs", "asker.mjs"), imp(jan, "native", "organs", "word-ties.mjs")]);
  return { P, S, A, T };
})());

const wordnetZip = () => { const z = process.env.WORDNET_ZIP || path.join(os.homedir(), "nltk_data", "corpora", "wordnet.zip"); return fs.existsSync(z) ? z : null; };
const ties = new Map();   // "pos|a|b" → { r, synset } — what WordNet says, kept for the process (the ties are not the person's)
const low = (s) => String(s ?? "").toLowerCase();

/** a frame the engine read, written as the claim Penelope's sameness takes (holograph.mjs frames: kriya, neg, roles with their kāraka label) */
export function claimOfFrame(f) {
  return { pred: low(f.kriya), polarity: f.neg ? "deny" : "affirm", roles: new Map(f.roles.filter((r) => !r.act).map((r) => [r.label, { word: low(r.who), name: !!r.name, which: low(r.which ?? "") }])) };
}

/**
 * makeJudge({ dir }) → { prepare(frames), judge(claimsA, claimsB), accept(id), refuse(id), offered, gap }
 *   prepare   asks WordNet, in ONE batch, for every pair of predicates and of plain fillers that the frames put against each other
 *   judge     Penelope's verdict for the person: { v: same | not same | cannot tell, conditions, offered, entails, why }
 *   accept / refuse   the person's own say about one offered tie (testimony on their log); the next judge rests on it
 */
export async function makeJudge({ dir = null } = {}) {
  const { P, S, A, T } = await load();
  const zip = wordnetZip(), logDir = dir ?? fs.mkdtempSync(path.join(os.tmpdir(), "compare-belief-")), h = P.open("compare-belief", { dir: logDir, writer: "penelope" });
  const WN = {};   // what janus's slot reads: "pos|a|b" → { r, synset }; Penelope asks "verb" of a predicate and "noun" of a plain filler, so an adjective's tie (tall/short) is kept under "verb" too
  const JW = T.makeWordTies({ grammar: { rowsOf: () => [] }, lexicon: { get: () => [], want: async () => {} }, wordnet: WN });
  const sameness = S.makeSameness({ slot: JW.slot, relate: () => null, rests: ["janus word ties: WordNet 3.0 only; the Wiktionary giver is not wired here", "no converse relation is supplied (Penelope's own declared limit)"] });
  const refresh = () => { for (const [k, v] of ties) WN[k] = v; };

  /** the pairs about to be judged: every predicate of one side against every predicate of the other that differs, and the plain (non-name) fillers of the same kāraka that differ */
  async function prepare(framesA, framesB) {
    if (!zip) return { gap: "no_wordnet", why: "set WORDNET_ZIP to nltk_data's corpora/wordnet.zip: no tie can be offered, so only identical words meet" };
    const want = new Map();
    const add = (a, b, pos) => { if (!a || !b || a === b || a === "?" || b === "?") return; const k = `${pos}|${[a, b].sort().join("|")}`; if (!ties.has(k)) want.set(k, [a, b]); };
    for (const x of framesA) for (const y of framesB) {
      add(low(x.kriya), low(y.kriya), "pred");
      for (const r of x.roles) { const q = y.roles.find((z) => z.label === r.label); if (q && !r.name && !q.name && !r.act && !q.act) add(low(r.who), low(q.who), "noun"); }
    }
    if (!want.size) return { asked: 0 };
    const triples = []; for (const [k, [a, b]] of want) { const pos = k.split("|")[0]; for (const p of pos === "pred" ? ["verb", "adj", "noun"] : ["noun"]) triples.push([p, a, b]); }
    const got = T.wordnetTies(triples, { zip });
    for (const [k, [a, b]] of want) {
      const pos = k.split("|")[0], use = pos === "pred" ? ["verb", "adj", "noun"] : ["noun"], asked = pos === "pred" ? "verb" : "noun";
      const best = use.map((p) => got[`${p}|${a}|${b}`]).find((x) => x && x.r !== "unknown" && x.r !== "none") ?? { r: "none" };
      ties.set(`${asked}|${a}|${b}`, best);
      ties.set(`${k}`, best);   // the batch is remembered under its own key too, so the pair is not asked again
    }
    refresh(); return { asked: want.size };
  }
  const who = () => A.personOf(P.entries(h), PERSON);
  const judge = (claimsA, claimsB) => { refresh(); return sameness.judge(claimsA, claimsB, who()); };
  return {
    prepare, judge, dir: logDir,
    accept: (id) => A.say(P, h, PERSON, id, "affirm"), refuse: (id) => A.say(P, h, PERSON, id, "deny"),
    /** what the person has said of one tie: "yes" (accepted), "no" (refused), "unsaid", or "conflict" (those they trust disagree) — Penelope's asker, read from their own log */
    stands: (id) => who().accepts(id).v,
    gap: zip ? null : { gap: "no_wordnet" },
  };
}
