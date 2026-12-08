// native/chat/outcomes.mjs — DEF, EVA, REC FOR A THING ASKED ABOUT: what the chat takes it to be, whether a giver licenses that, and what it learns from what the person does next.
// The owner (2026-11-24): "we can NEVER predict what will be asked, so we must teach the system to DEF EVA REC and learn, not to solve for everything that could happen". So nothing here names a person, a
// phrase or a case. The loop is the same for any "who is X":
//   DEF   the chat defines what it takes X to be: its READINGS (a name; a description of whoever holds a role), each generated only where the marks the reader gave allow it (a name carries no determiner and
//         no post-modifier; a description is a common noun), never one route chosen by a part-of-speech tag. The marks of the ask (not its words) are its SIGNATURE.
//   EVA   each reading is put to a giver and must be LICENSED by it (a giver's record that names X, with every word the person typed). A reading that is not licensed is passed over to the next; "I read the article"
//         is an action, not an answer. The person's reply is evidence too: a push-back is a verdict against the reading that was used, a message that goes on is a weaker one for it.
//   REC   every answer is written to the log with its signature, its reading, the giver and the standing it was given; the verdict that follows is written beside it. At the start of the next thread the record is read
//         back (the same pattern as the gender corrections): readings are tried in the order the record favours for that signature. No threshold is set here: the order is the posterior mean of accepted against
//         rejected with a uniform prior (a declared dial, with its reason below), and with no record the declared default order stands.
// PURE except `bookOf`'s input (log entries handed in). No clock, no fetch.

export const KIND = "outcome";   // an answer (REC·Figure)
export const JUDGED = "outcome_verdict";   // the verdict on it (EVA·Figure): a kind has one cell in the log, so the two are two kinds
export const KINDS = Object.freeze([KIND, JUDGED]);
/** the readings of "who is X", in the DEFAULT order (used where the record is silent): what the thread already holds about a being of that name first (it costs nothing and the person put it there or a giver already licensed it); then a name, asked of the givers because that is the cheap question and its license is strict (every typed word in the label); then a description of whoever holds a role */
export const READINGS = Object.freeze(["held", "name", "description"]);
/** the universal classes a word of a name can have when it is typed without capitals (the reader tags "howard shore" as a name and an adjective, "mickey mouse" as a name and a noun) */
export const CONTENT = Object.freeze(["PROPN", "NOUN", "ADJ", "VERB", "X"]);

/** the marks of an ask, as a key: what the reader saw, never what was said. Two asks with the same marks are the same kind of ask. */
export function signatureOf({ wh = "?", cop = false, upos = "?", hasDet = false, hasPost = false, caps = false } = {}) {
  return [`wh:${wh}`, cop ? "cop" : "nocop", `head:${upos}`, hasDet ? "det" : hasPost ? "post" : "bare", caps ? "cap" : "low"].join("|");
}

/** DEF: the readings an ask can have, from its marks. A name has no determiner and no post-modifier (the NP is the run of words itself) and the run is not empty; a description is a common noun. */
export function readingsOf({ upos, hasDet = false, hasPost = false, name = null, held = false } = {}) {
  const out = [];
  if (held) out.push("held");   // the thread holds sentences about a being with exactly that name
  if (name && !hasDet && !hasPost) out.push("name");
  if (upos === "NOUN") out.push("description");
  return out;
}

/** the record, folded: for each signature and reading, how many answers were later judged against it and how many went on unchallenged. Entries are the log's `outcome` entries, in log order. */
export function bookOf(entries = []) {
  const answered = new Map(), table = new Map(), events = new Map();   // `events`: per signature, the judgments in the order they came (the trail)
  const trail = (a, verdict) => { const l = events.get(a.sig) ?? []; l.push({ reading: a.reading, verdict }); events.set(a.sig, l); };
  for (const e of entries) {
    const b = e?.body ?? {}; if (!KINDS.includes(e?.kind) || !b.ref) continue;
    if (b.event === "answered") answered.set(b.ref, { sig: b.sig, reading: b.reading, door: b.door ?? null, label: b.label ?? null, verdict: null });
    else if (b.event === "judged" && answered.has(b.ref)) answered.get(b.ref).verdict = b.verdict;
  }
  for (const a of answered.values()) { if (!a.verdict) continue; const k = `${a.sig}\t${a.reading}`, t = table.get(k) ?? { accepted: 0, rejected: 0 }; if (a.verdict === "rejected") t.rejected++; else t.accepted++; table.set(k, t); trail(a, a.verdict); }
  const add = (ref, rec) => { answered.set(ref, { ...rec, verdict: null }); };
  const judge = (ref, verdict) => { const a = answered.get(ref); if (!a || a.verdict) return; a.verdict = verdict; const k = `${a.sig}\t${a.reading}`, t = table.get(k) ?? { accepted: 0, rejected: 0 }; if (verdict === "rejected") t.rejected++; else t.accepted++; table.set(k, t); trail(a, verdict); };
  return { table, events, add, judge, tally: (sig, reading) => table.get(`${sig}\t${reading}`) ?? { accepted: 0, rejected: 0 }, rows: () => [...table].map(([k, t]) => { const [sig, reading] = k.split("\t"); return { sig, reading, ...t, score: scoreOf(t) }; }).sort((a, b) => b.score - a.score) };
}

/** the posterior mean of "this reading is the right one", with a uniform prior (one accepted and one rejected, imagined): a dial with a reason: the smallest prior that never gives 0 or 1 on a thin record */
export const scoreOf = (t) => ((t?.accepted ?? 0) + 1) / ((t?.accepted ?? 0) + (t?.rejected ?? 0) + 2);

// ---- STIGMERGY: the rules about how rules are made. The owner (2026-11-24): "it needs to make rules about how it makes rules for itself; use Wilson's ants as a possible source of thinking".
// E. O. Wilson's colonies decide with no centre: a worker leaves a trace where it has been (stigmergy); a trace that is walked again is reinforced and one that is not evaporates; an alarm marks a place to avoid; a few scouts
// keep walking where the trails do not go, so a better route can be found; and the colony's habits are the traces that survived, not instructions. The record above is such a trail store. These are the LAWS BY WHICH A RULE
// (an order of readings for a kind of ask) IS MADE, KEPT, TESTED AND UNMADE. They are declared here, each with its reason, shown in the Discourse panel with the numbers they currently give, and every parameter is derived from
// the record's own spread or from a seeded null, never set by hand.
export const META = Object.freeze([
  { id: "M1", name: "deposit", law: "Every answer a giver licensed lays a trace on (signature of the ask, reading used). The person's next message settles it: going on reinforces the trace (+1), pushing back sounds an alarm on it (-1).", why: "The person is the only judge the chat has that is not itself; a verdict is evidence, and silence is the weaker evidence." },
  { id: "M2", name: "evaporate", law: "A trace weakens as its signature is met again: an event's weight halves for every n judgments that have come after it, where n is how many times that signature has been judged.", why: "The memory is the colony's own tempo: a signature met rarely keeps its history long, one met often refreshes quickly. No half-life is chosen." },
  { id: "M3", name: "promote", law: "A reading becomes a RULE for a signature only when its acceptance beats a seeded permutation null (verdicts shuffled among the readings, 2,000 draws, past the 97.5th percentile) and at least 4 judgments and 2 readings have been seen.", why: "The repo's own standard: a number is believed against a shuffled null, not against a line. With too few judgments the null cannot be beaten, so no rule is made." },
  { id: "M4", name: "unmake", law: "A rule is a trace like any other: it is recomputed from the record every time, so a run of push-backs on its reading unmakes it.", why: "A rule that cannot be unmade is a guess that has stopped being tested." },
  { id: "M5", name: "scout", law: "Once a signature has been judged, whatever the rule, the reading it does not favour is tried first with probability 1/(n+2) (n = judgments of that signature), drawn from a generator seeded by the thread and the turn. With nothing judged there is no favoured reading to scout from.", why: "Scouts keep the colony from freezing on its first trail; the share shrinks as evidence grows and never reaches zero. Seeded, so the order of a thread can be replayed." },
  { id: "M6", name: "rules of rules", law: "These laws are themselves a record: the panel shows each with the numbers it now gives, and a law is only changed by the owner, with the evidence beside it.", why: "Making rules about making rules must stay inspectable, or it is the model-in-the-loop by another name." },
]);

/** a small seeded generator (mulberry32): the same record and seed give the same draws */
export const seedOf = (str) => { let h = 2166136261; for (const c of String(str)) { h ^= c.codePointAt(0); h = Math.imul(h, 16777619); } return h >>> 0; };
export const rngOf = (seed) => { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };

/** M1 + M2: the strength of each reading's trace for a signature: +1 for each judgment that went on, -1 for each push-back, each weighed 2^(-age/n) */
export function strengths(book, sig) {
  const ev = book?.events?.get(sig) ?? [], n = ev.length, out = {};
  ev.forEach((e, i) => { out[e.reading] = (out[e.reading] ?? 0) + (e.verdict === "rejected" ? -1 : 1) * 2 ** (-(n - 1 - i) / n); });
  return out;
}

/** M3: the rule for a signature, if the record beats its own null. The statistic is how far the best reading's acceptance rate stands above that of all the others; the null shuffles the verdicts among the events. */
export function promote(book, sig, { draws = 2000, seed = 1 } = {}) {
  const ev = book?.events?.get(sig) ?? [], readings = [...new Set(ev.map((e) => e.reading))];
  if (ev.length < 4 || readings.length < 2) return null;
  const memo = (book._rules ??= new Map()), key = `${sig}|${seed}|${draws}|${ev.length}|${ev.filter((e) => e.verdict === "rejected").length}`;   // the null is the expensive part: it is drawn once for a record that has not changed
  if (memo.has(key)) return memo.get(key);
  const done = (r) => (memo.set(key, r), r);
  const stat = (list) => { let best = -Infinity, who = null; for (const r of readings) { const mine = list.filter((e) => e.reading === r), rest = list.filter((e) => e.reading !== r); if (!mine.length || !rest.length) continue; const rate = (l) => l.filter((e) => e.verdict !== "rejected").length / l.length, d = rate(mine) - rate(rest); if (d > best) { best = d; who = r; } } return { d: best, who }; };
  const obs = stat(ev); if (!(obs.d > 0)) return done(null);
  const rnd = rngOf(seed), verdicts = ev.map((e) => e.verdict); let ge = 0;
  for (let k = 0; k < draws; k++) { const v = [...verdicts]; for (let i = v.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [v[i], v[j]] = [v[j], v[i]]; } if (stat(ev.map((e, i) => ({ reading: e.reading, verdict: v[i] }))).d >= obs.d) ge++; }
  const p = (ge + 1) / (draws + 1);
  return done(p <= 0.025 ? { sig, reading: obs.who, p: Math.round(p * 10000) / 10000, spread: Math.round(obs.d * 100) / 100, judged: ev.length } : null);
}
export const rulesOf = (book, { seed = 1 } = {}) => [...(book?.events?.keys() ?? [])].map((sig) => promote(book, sig, { seed: seed ^ seedOf(sig) })).filter(Boolean);

/** the order to try the readings in (M1-M5): the rule for the signature first if the record has made one, else by trace strength, the declared default order where the traces tie; then, with probability 1/(n+2), the two leading readings swap (a scout) */
export function orderReadings(readings, sig, book, { seed = null } = {}) {
  const rank = new Map(READINGS.map((r, i) => [r, i])), st = strengths(book, sig), rule = promote(book, sig, { seed: seedOf(sig) });   // the rule's null has one fixed seed per signature: whether a rule exists must not depend on the draw of the day
  const out = [...readings].sort((a, b) => ((rule?.reading === b) - (rule?.reading === a)) || ((st[b] ?? 0) - (st[a] ?? 0)) || ((rank.get(a) ?? 9) - (rank.get(b) ?? 9)));
  const n = book?.events?.get(sig)?.length ?? 0;
  if (seed != null && n > 0 && out.length > 1 && rngOf(seed ^ seedOf(`scout:${sig}`))() < 1 / (n + 2)) [out[0], out[1]] = [out[1], out[0]];
  return out;
}

/** the laws with the numbers they give now, for the panel */
export function metaView(book, { seed = 1 } = {}) {
  const sigs = [...(book?.events?.keys() ?? [])], rules = rulesOf(book, { seed });
  const now = { M1: `${[...(book?.table?.values() ?? [])].reduce((n, t) => n + t.accepted + t.rejected, 0)} judgments laid down so far`, M2: sigs.length ? sigs.map((g) => `${g}: halves every ${book.events.get(g).length}`).join("; ") : "no signature judged yet", M3: rules.length ? `${rules.length} rule${rules.length === 1 ? "" : "s"} made` : "no rule made yet (the record does not beat its null)", M4: "recomputed at every ask", M5: sigs.length ? sigs.map((g) => `${g}: ${Math.round(100 / (book.events.get(g).length + 2))}%`).join("; ") : "no scouts until a signature has been judged", M6: "this list" };
  return { laws: META.map((m) => ({ ...m, now: now[m.id] })), rules };
}

/** the log entries for an answer and for the verdict on it */
export const answeredEntry = (thread, turn, rec) => ({ cell: "REC·Figure", kind: KIND, addr: `${thread}:o${turn}:answered`, body: { event: "answered", ref: `${thread}:${turn}`, thread, ...rec } });
export const judgedEntry = (thread, turn, verdict, how) => ({ cell: "EVA·Figure", kind: JUDGED, addr: `${thread}:o${turn}:judged`, body: { event: "judged", ref: `${thread}:${turn}`, thread, verdict, how } });

/** what the person's next message says about the answer before it: a push-back is an explicit verdict against it; a message that goes on is taken as acceptance, which is weaker and is recorded as `continued` */
export const verdictOf = (dispute) => (dispute ? { verdict: "rejected", how: "pushed back" } : { verdict: "accepted", how: "continued" });
