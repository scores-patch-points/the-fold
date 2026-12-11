// native/chat/discourse.mjs — THE CHAT'S THEORY OF THE DISCOURSE, AS A SYSTEM, AND THE CHECKS THAT AUDIT IT.
// The owner (2026-11-24): "it doesn't have a real sense of what is happening. let's make that auditable", then "a panel where we can see the systems theory of the discourse". acts.mjs already makes the
// chat say, per message, what it thinks the message IS (claims that rest on marks and can be wrong). What was missing is the level above: a model of the CONVERSATION as one system that can be looked
// at whole. This file builds it from records the thread keeps (one ledger entry per message the user typed, written by thread.mjs), and states it in the terms of a system:
//   STOCKS      what accumulates: the facts held, the beings known, the claims the chat has put on the record (each with what it rests on and its present standing), what it is waiting on
//   FLOWS       the turns: a message in, the act it was taken as (and the marks that say so), what the chat did (lookups, withdrawals, answers), what changed in the stocks, the reply out
//   FEEDBACK    disputes: a message that pushes back on the chat's last answer, and what, if anything, it changed
//   BOUNDARY    what the chat cannot do or did not do: typed gaps, messages it could not place
//   FIT         checks of the theory against its own record. Each is a structural rule over the ledger (no threshold, no language pattern: the marks come from the reader), each says PASS or FAIL
//               with the turns that decide it. A theory that fails its checks is shown as failing: the panel is not there to look well.
// PURE: no fetch, no fs, no clock. It reads the ledger and the claim book it is handed and writes words and numbers; whatever is shown can be traced to a ledger entry (a message, a step, a snapshot).
//   theoryOf({ ledger, claims, state, threadId }) -> Discourse@1
import { LABEL, MARK_TEXT } from "./acts.mjs";
import { thoughtsOf } from "./thoughts.mjs";

export const SCHEMA = "Discourse@1";

/** the acts the chat could not place: a message that is neither a typed act nor a typed gap leaves the theory without an account of it */
export const UNPLACED = Object.freeze(["fragment"]);
/** the content classes (universal POS marks) of a word that can be part of a name the person typed without capitals */
/** the reply types that are ANSWERS (a lookup, a recall, an identity): the ones a person can push back on; "Noted." is not one */
export const ANSWER_TYPES = Object.freeze(["reference", "identity", "answer", "relational"]);
/** the standings of a claim that is still HELD as true: a giver's word is `licensed` and never `supported` (ideation.mjs); `refuted`, `suspended` and `unresolved` are not held */
export const HELD = Object.freeze(["supported", "licensed"]);
export const NAME_TAIL = Object.freeze(["NOUN", "ADJ", "VERB", "PROPN", "X"]);

const lc = (s) => String(s ?? "").toLowerCase();
// runs of white space become one space, and the ends are trimmed
const squeeze = (s) => { let o = "", gap = false; for (const ch of String(s ?? "")) { if (ch.trim() === "") { gap = o !== ""; continue; } if (gap) o += " "; gap = false; o += ch; } return o; };
const withoutTail = (s) => { let e = s.length; while (e > 0 && (s[e - 1] === "." || s[e - 1].trim() === "")) e--; return s.slice(0, e); };   // a reply without its final periods
const clip = (s, n = 160) => { const t = squeeze(s); return t.length > n ? `${t.slice(0, n - 1)}…` : t; };
const plural = (n, w) => `${n} ${w}${n === 1 ? "" : "s"}`;
const actLabel = (a) => LABEL.eng[a] ?? a ?? "something I couldn't place";
const markWords = (ms) => (ms ?? []).map((k) => MARK_TEXT.eng[k] ?? k.replaceAll("_", " "));

/** what moved in the stocks between two snapshots, in words (a snapshot is thread.mjs's own counters and names) */
export function deltaOf(before, after) {
  const out = [];
  if (!before || !after) return out;
  const d = (k) => (after[k] ?? 0) - (before[k] ?? 0);
  if (d("facts")) out.push(`${d("facts") > 0 ? "+" : ""}${plural(d("facts"), "sentence")} held`);
  if (d("referents")) out.push(`${d("referents") > 0 ? "+" : ""}${plural(d("referents"), "being")} known`);
  if (before.topic !== after.topic) out.push(`focus: ${before.topic ?? "none"} → ${after.topic ?? "none"}`);
  if (before.asked !== after.asked) out.push(`waiting on you: ${before.asked ?? "nothing"} → ${after.asked ?? "nothing"}`);
  if (before.pending !== after.pending) out.push(`open gap: ${before.pending ?? "none"} → ${after.pending ?? "none"}`);
  if (d("withdrawn")) out.push(`${d("withdrawn") > 0 ? "+" : ""}${plural(d("withdrawn"), "sentence")} set aside`);
  if (before.binding !== after.binding) out.push(`pronoun settled: ${before.binding ?? "none"} → ${after.binding ?? "none"}`);
  if (d("told")) out.push(`${plural(Math.abs(d("told")), "class")} settled by you`);
  if (before.language !== after.language) out.push(`language: ${before.language} → ${after.language}`);
  return out;
}

/** what the chat DID on a turn, in words, from the steps and tools its own reply carried */
export function didOf(rec) {
  const out = [];
  for (const s of rec.steps ?? []) {
    if (s.step === "reference") out.push(`looked up “${s.searched ?? "?"}” in ${s.giver ?? "a giver"}${String(s.giver ?? "").startsWith("Wikidata") && Array.isArray(s.candidates) ? `: ${plural(s.candidates.length, "hit")}, took ${s.out ?? "the first person"}${s.chosen ? ` (${s.chosen})` : ""}, the first that is a person` : `: took ${s.out ?? "its answer"}${s.chosen && s.chosen !== s.out ? ` (${s.chosen})` : ""}`}`);
    else if (s.step === "identity") out.push(s.known ? "answered from beings the thread already holds" : "looked for who this is in the thread");
    else if (s.step === "fragment") out.push("could not place the message");
    else if (s.step === "correction") out.push("took the previous message back" + (s.withdrew ? ` (claim ${s.withdrew})` : ""));
    else if (s.step === "rebound") out.push(`re-bound ${s.name}${s.was ? ` (was ${s.was})` : ""} because you said so`);
    else if (s.step === "readings") out.push(`took the ask as ${s.can?.length ? s.can.join(" or ") : "nothing it could look up"}; tried in the order ${s.order?.join(", ") || "none"}${(s.record ?? []).length ? ` (record: ${s.record.join("; ")})` : ""}`);
    else if (s.step === "falsify") out.push(`tried to refute “${s.of}” (${s.giver}): ${s.verdict}; ${(s.tests ?? []).map((t) => t.test === "rivals" ? `${(t.found ?? []).length} other with the same label` : `${t.giver} ${t.answered ? (t.same ? "names the same" : `names ${t.entity}`) : "had nothing"}`).join(", ")}`);
    else if (s.step === "disputed") out.push(`took ${s.of} back (${s.by}): withdrew its claim and ${s.sentences ?? 0} sentence${s.sentences === 1 ? "" : "s"}; ${(s.alternatives ?? []).length ? `other candidates: ${s.alternatives.join("; ")}` : "no other candidate"}`);
    else if (s.step === "chosen") out.push(s.none ? `no candidate's description holds ${(s.none ?? []).join(", ") || "that"}` : `chose ${s.label}: ${s.by}`);
    else if (s.step === "attempts") out.push(`could not license an answer: ${(s.attempts ?? []).map((a) => a.reading === "name" ? `as a name “${a.name}” (${(a.tried ?? []).join(", ")})` : `as a description of “${a.head}” (${a.reason})`).join("; ")}`);
    else if (s.step === "relational") out.push(s.answers ? `found ${plural(s.answers, "answer")} in what was told` : "searched what was told: no answer");
    else if (s.step === "negated") out.push("found a told sentence that says it did NOT happen");
    else if (s.step === "verb_stand_in") out.push(s.ran === false ? "could not look for a verb that means the same (the embedder was not reachable)" : "looked for a verb that means the same");
    else if (s.step === "research") out.push(`tried the doors that fill a “${s.gap}” gap: ${s.doors?.length ? s.doors.join(", ") : "none declared"}`);
    else if (s.step === "no_research") out.push(`did not look anything up: ${s.why}`);
    else if (s.step === "prosify") out.push(s.gap === "brought_new" ? `the model's wording of the record brought ${(s.brought ?? []).join(", ")}, which the record does not hold: refused, the mechanical words stand` : s.gap === "too_slow" ? `the model was too slow to word it (over ${Math.round((s.budget_ms ?? 0) / 1000)} s, ${s.of}): the mechanical words stand` : `the model could not word it (${s.gap}): the mechanical words stand`);
    else if (s.step === "mouth_said") out.push(`read back what the model said: it brought ${(s.introduced ?? []).join(", ")}, which nothing held (possible only, not told)`);
    else if (s.step === "source_belief") out.push(`asked ${s.asks}: ${s.because}`);
    else if (s.step === "own_sources") out.push(s.ok ? `found it in your own sources (${s.source})` : `your own sources did not answer (${s.gap})`);
    else if (s.step === "route") out.push(`took the marks as asking a time of an event not yet over: a source must state a date from ${s.from ?? "today"} on`);
    else if (s.step === "ellipsis") out.push(`read it in full as “${s.read_as}”`);
    else if (s.step === "refined") out.push(`took “${s.added}” as part of the question it had left open, “${s.of}” (${s.gap})`);
    else if (s.step === "language") out.push(`checked what language it is${s.language ? ` (${s.language})` : ""}`);
    else if (s.step === "addressed") out.push(`took it as said to ${s.to}`);
    else out.push(s.step);
  }
  if (!out.length && rec.reply?.type === "read") out.push("read it into the thread as something you told me");
  return out;
}

/** the claims of a turn, with their present standing (the book may have moved since): label, who licensed it, why */
const claimView = (c) => ({ id: c.id, label: clip(c.label, 140), standing: c.standing, door: c.door ?? null, basis: clip(c.assessed?.basis ?? "", 160), license: clip(c.assessed?.license ?? "", 140), by: c.assessed?.by ?? null });

/** a message pushes back on what the chat said: an opening “no” (the reader's mark), or a statement whose subject is “you” (the chat is who it speaks of) */
const isDispute = (rec) => (rec.marks ?? []).includes("correction_mark") || !!rec.aboutChat;
/** a push-back REVISED something: a sentence set aside, a pronoun re-bound or a class settled, or the reply is itself a correction. Adding the message to what is held is not a revision. */
const revised = (r) => (r.after?.withdrawn ?? 0) > (r.before?.withdrawn ?? 0) || (r.after?.told ?? 0) !== (r.before?.told ?? 0) || r.after?.binding !== r.before?.binding || r.reply?.type === "correction";

/** WHAT THE CHAT BELIEVES, in plain terms, as it stood when turn `cut` had ended: the sentences it holds (who said each, and whether it was taken back), the beings it knows, what it is unsure of.
 *  `held` is read from the thread: { sentences: [{ order, text, given }], takenBack: { [order]: turn }, beings: [{ name, kind, first }] }. Pure: every line is a field of the record, none is generated. */
export function beliefsOf({ held = null, ledger = [], cut = 0, draws = [], leans = null, choices = [] } = {}) {
  const facts = cut ? ledger[cut - 1]?.after?.facts ?? 0 : 0, turnOf = (o) => { const i = ledger.findIndex((r) => (r.after?.facts ?? 0) > o); return i < 0 ? null : ledger[i].n; };
  const holds = (held?.sentences ?? []).filter((x) => x.order < facts).map((x) => { const back = held?.takenBack?.[x.order]; return { text: x.text, from: x.given ?? "you", turn: turnOf(x.order), status: back != null && back <= cut ? "taken back" : "held", ...(back != null && back <= cut ? { takenBackAt: back } : {}) }; });
  const beings = (held?.beings ?? []).filter((b) => b.name && (b.first ?? 0) < facts).map((b) => ({ name: b.name, kind: b.kind ?? null }));
  const refinedTurns = new Set(ledger.flatMap((r) => (r.steps ?? []).filter((s) => s.step === "refined" && s.turn != null).map((s) => s.turn)));
  const unsure = [];
  for (const r of ledger) {
    const read = (r.steps ?? []).find((s) => s.step === "ellipsis")?.read_as;
    if (r.reply?.handled === false && r.reply?.gap && !refinedTurns.has(r.wp ?? r.n)) unsure.push({ what: read ?? r.message, why: clip((r.steps ?? []).find((s) => s.step === "refined")?.why ?? r.reply.text, 220), turn: r.n, kind: "unanswered" });   // a refined question says its own reason, not the preamble about how it was read
    if (r.act?.open) unsure.push({ what: clip(r.message, 80), why: `I took it as ${actLabel(r.act.working)}; it could also be ${(r.act.alternatives ?? []).map(actLabel).join(" or ")}`, turn: r.n, kind: "unclear" });
  }
  return { schema: "Beliefs@1", at: cut, holds, beings, unsure, draws, leans, choices };
}

export function theoryOf({ ledger: whole = [], claims: allClaims = [], claimsOn = true, state = null, threadId = null, learned = {}, at = null, about = null, held = null, expectations = {}, sources = null } = {}) {
  // A CURSOR: with `at`, the theory is the one the record gives when turn `at` had ended: the turns up to it, the claims those turns put on the record, and the checks over only those. Nothing after it is read.
  // `about` is what the chat took the conversation to be about at that turn (where.snapshot(at)), handed in: this file stays pure. TYPED GAP: a claim's standing is read as it is NOW; its standing at the cursor
  // needs the log replayed to that turn.
  const total = whole.length, cut = at === null || at === undefined ? total : Math.max(0, Math.min(total, Math.trunc(Number(at)) || 0));
  const ledger = whole.slice(0, cut), seen = new Set(ledger.flatMap((r) => r.claimIds ?? [])), claims = cut === total ? allClaims : allClaims.filter((c) => seen.has(c.id));
  const book = new Map(claims.map((c) => [c.id, c]));
  const turns = ledger.map((rec, i) => {
    const prior = ledger[i - 1] ?? null, delta = deltaOf(rec.before, rec.after);
    const act = rec.act?.working ?? null;
    return {
      n: rec.n, message: rec.message, at: rec.at ?? null,
      taken: { act, label: actLabel(act), marks: markWords(rec.marks), alternatives: (rec.act?.alternatives ?? []).map(actLabel), open: !!rec.act?.open, aboutChat: !!rec.aboutChat },
      did: didOf(rec), changed: delta, layers: rec.layers ?? null,   // EOT → mechanical → prosified, as that reply had them
      replied: { text: clip(rec.reply?.text, 260), type: rec.reply?.type ?? null, handled: !!rec.reply?.handled, gap: rec.reply?.gap ?? null, from: rec.reply?.from ?? null },
      claims: (rec.claimIds ?? []).map((id) => book.get(id)).filter(Boolean).map(claimView),
      dispute: isDispute(rec) && !!prior, revised: isDispute(rec) && !!prior && revised(rec),
      flags: [],
    };
  });

  // ---- the checks. Each returns { turns: [n...], evidence: [..] }; a check with turns FAILS; the failing turns carry the check's id.
  const checks = [];
  const add = (id, rule, fail, evidence, severity = "fail") => { checks.push({ id, rule, ok: !fail.length, severity, turns: fail, evidence }); for (const n of fail) turns.find((t) => t.n === n)?.flags.push({ id, severity }); };

  // K1: every message ends up as a typed act. A message the chat "can't place" leaves the theory with no account of it.
  { const f = ledger.filter((r) => UNPLACED.includes(r.act?.working)); add("K1", "Every message is taken as a typed act (a question, a statement, a request, a correction…), or the chat says plainly that it could not read it", f.map((r) => r.n), f.map((r) => `turn ${r.n}: “${clip(r.message, 60)}” was taken as “${actLabel(r.act?.working)}”${(r.marks ?? []).length ? `, though it carries ${markWords(r.marks).join(", ")}` : ""}`)); }

  // K2: a push-back must move something. Resting only on the reader's marks: a message that pushes back and leaves every stock where it was is a theory that did not take it in.
  { const f = [], ev = [];
    ledger.forEach((r, i) => { if (!isDispute(r) || !i) return; if (!revised(r)) { f.push(r.n); ev.push(`turn ${r.n}: “${clip(r.message, 60)}” pushes back (${(r.marks ?? []).includes("correction_mark") ? "an opening “no”" : "it is said about “you”"}) and nothing was withdrawn, re-bound or revised`); } });
    add("K2", "A message that pushes back on the chat changes something: a claim withdrawn, a pronoun re-bound, a sentence set aside", f, ev); }

  // K3: the chat's own answers are claims, and a claim can be disputed. An answer that rests on a giver's claim (it proposed the claim that turn, or it quotes the claim's own words) and that the very next
  // message pushes back on still stands as held, with nothing said about it.
  const restsOn = (r) => { const own = (r.claimIds ?? []).map((id) => book.get(id)).filter((c) => c?.door === "given"), said = lc(r.reply?.text); return [...new Set([...own, ...claims.filter((c) => c.door === "given" && lc(c.label).length > 3 && said.includes(lc(c.label)))])]; };
  if (!claimsOn) checks.push({ id: "K3", rule: "An answer that rests on a giver's claim is not simply held as true once the person pushes back on it", ok: null, severity: "na", turns: [], evidence: ["not evaluated: janus is not mounted here, so the standing of the chat's claims cannot be read"] });
  else { const f = [], ev = [];
    ledger.forEach((r, i) => { const given = restsOn(r), next = ledger[i + 1]; if (!given.length || !next || !isDispute(next)) return;
      if (given.some((c) => HELD.includes(c.standing))) { f.push(r.n); ev.push(`turn ${r.n}: “${clip(r.reply?.text, 70)}” rests on a giver's record (“${clip(given[0].label, 50)}”, ${given[0].standing}) and is still held after you pushed back on it (turn ${next.n}); nothing marks it as disputed`); } });
    add("K3", "An answer that rests on a giver's claim is not simply held as true once the person pushes back on it", f, ev); }

  // K4: an answer that was pushed back on is not given again unchanged. The disputed answer is the reply just before the push-back; only answers count (a lookup, a recall), never "Noted."
  { const f = [], ev = [], text = (r) => withoutTail(lc(r?.reply?.text)), answered = (r) => ANSWER_TYPES.includes(r?.reply?.type) && !!r.reply.handled && !!text(r);
    ledger.forEach((r, j) => { if (!j || !isDispute(r) || !answered(ledger[j - 1])) return; const was = ledger[j - 1];
      for (const later of ledger.slice(j + 1)) if (answered(later) && !isDispute(later) && (text(later).includes(text(was)) || text(was).includes(text(later)))) { f.push(later.n); ev.push(`turn ${later.n}: said again what turn ${was.n} said (“${clip(later.reply.text, 60)}”), after you pushed back at turn ${r.n}`); } });
    add("K4", "After the person pushes back on an answer, the chat does not give the same answer again unchanged", [...new Set(f)], ev); }

  // K5: a statement about the chat ("you're wrong") is not a fact about the world. It is stored only if the chat can say it did so on purpose.
  { const f = ledger.filter((r) => r.aboutChat && r.act?.working === "statement" && r.reply?.type === "read" && (r.after?.facts ?? 0) > (r.before?.facts ?? 0));
    add("K5", "A statement the person makes about the chat (its subject is “you”) is not stored as a fact about the world", f.map((r) => r.n), f.map((r) => `turn ${r.n}: “${clip(r.message, 60)}” is about “you” and was held as a sentence you told me (“${clip(r.reply?.text, 30)}”)`)); }

  // K6 (a caution, not a failure): the lookup used everything the person typed as the name. The reader's marks say whether the next word could be part of one.
  { const f = [], ev = [];
    for (const r of ledger) for (const s of r.steps ?? []) { if (s.step !== "reference" || !s.searched || !Array.isArray(r.words)) continue;
      const want = lc(s.searched).split(" ").filter(Boolean), ws = r.words.map((w) => lc(w[0]));
      for (let i = 0; i + want.length <= ws.length; i++) if (want.every((w, k) => ws[i + k] === w)) { const nxt = r.words[i + want.length]; if (nxt && NAME_TAIL.includes(nxt[1])) { f.push(r.n); ev.push(`turn ${r.n}: looked up “${s.searched}”; the next word you typed, “${nxt[0]}”, was left out (the reader took it for ${nxt[1].toLowerCase()})`); } break; } }
    add("K6", "A lookup of a name uses every word the person typed after it that could belong to the name", [...new Set(f)], ev, "warn"); }

  // ---- stocks, from the snapshot and the claim book
  const chatClaims = claims.filter((c) => c.door === "given").map((c) => ({ id: c.id, text: clip(c.label, 140), rests_on: c.assessed?.license ? clip(c.assessed.license, 120) : (c.door ?? ""), standing: c.standing, by: "chat (from a giver)" }));
  const heard = claims.filter((c) => c.door && c.door !== "given").length;
  const failing = [...new Set(checks.filter((c) => !c.ok && c.severity === "fail").flatMap((c) => c.turns))];
  const account = { turns: turns.length, accounted: turns.filter((t) => !t.flags.some((f) => f.severity === "fail")).length, unaccounted: failing };
  return {
    schema: SCHEMA, thread: threadId, as_of_turn: turns.length, turns_total: total, cursor: cut, about, beliefs: beliefsOf({ held, ledger, cut, draws: sources?.draws ?? [], leans: sources?.leans ?? null, choices: sources?.choices ?? [] }), thinks: thoughtsOf({ ledger, expectations, cut, threadId }),
    theory: {
      system: "a conversation between you and the chat, one message at a time",
      parts: ["STOCKS: what has been told, who is known, what the chat has put on the record", "FLOWS: each message in, what it was taken as, what the chat did, what changed, the reply", "FEEDBACK: pushing back on an answer, and whether anything moved", "BOUNDARY: what it could not read or place", "FIT: the checks below, over its own record"],
    },
    stocks: { held: { sentences: state?.facts ?? 0, beings: state?.referents ?? 0, settled_by_you: state?.told ?? 0, set_aside: state?.withdrawn ?? 0 }, focus: state?.topic ?? null, waiting_on_you: state?.asked ?? null, open_gap: state?.pending ?? null, language: state?.language ?? null, claims: { given_by_a_giver: chatClaims.length, other: heard } },
    commitments: chatClaims,
    turns, checks, account,
    learned: { note: "what it has recorded about how asks of the same marks went: answers a giver licensed, and what the person did next (a push-back is an alarm on the reading used; a message that goes on reinforces it). The order readings are tried in follows the traces, and a rule is only made where the record beats its own shuffled null.", rows: (learned.rows ?? []).slice(0, 12).map((r) => ({ signature: r.sig, reading: r.reading, accepted: r.accepted, rejected: r.rejected, score: Math.round(r.score * 100) / 100 })), rules: learned.rules ?? [], laws: learned.laws ?? [] },
    boundary: turns.filter((t) => t.taken.act === "fragment" || t.taken.act === "unread" || t.replied.gap).map((t) => ({ turn: t.n, said: clip(t.message, 80), could_not: t.replied.gap ?? t.taken.act })),
    loops: turns.filter((t) => t.dispute).map((t) => ({ turn: t.n, said: clip(t.message, 80), pushes_back_on: "the chat's previous answer", revised: t.revised, held: !t.revised, changed: t.changed })),
  };
}
