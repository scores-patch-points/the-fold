// outcomes.test.mjs — DEF, EVA, REC for a thing asked about. The first part is PURE (marks, readings, the record, the order it implies). The second runs the loop through a real thread with STUB givers, on names and
// phrases that appear nowhere in the code: the point is that nothing in the loop is about them. Needs the real English priors (KHORA_PRIORS_DIR) for the thread part.
import test from "node:test"; import assert from "node:assert/strict"; import fs from "node:fs"; import os from "node:os"; import path from "node:path";
process.env.CHAT_PHAROS_DIR ||= fs.mkdtempSync(path.join(os.tmpdir(), "outcomes-"));   // a test never writes to the owner's log
import { signatureOf, readingsOf, orderReadings, bookOf, scoreOf, verdictOf, answeredEntry, judgedEntry, READINGS, META, strengths, promote, rulesOf, metaView, seedOf, rngOf } from "./outcomes.mjs";

test("DEF: the readings an ask can have come from its marks; a name has no determiner and no post-modifier, a description is a common noun", () => {
  assert.deepEqual(readingsOf({ upos: "NOUN", name: "alpha beta" }), ["name", "description"], "a bare common noun typed without capitals can be either");
  assert.deepEqual(readingsOf({ upos: "PROPN", name: "Alpha Beta" }), ["name"], "a proper noun is only a name");
  assert.deepEqual(readingsOf({ upos: "NOUN", hasDet: true, name: null }), ["description"], "the reader's determiner rules a name out");
  assert.deepEqual(readingsOf({ upos: "NOUN", hasPost: true, name: "chief officer" }), ["description"], "a post-modifier (“of France”) means the run is not the whole phrase");
  assert.deepEqual(readingsOf({ upos: "ADJ", name: null }), []);
});

test("the signature is made of marks, never words: two different people asked about the same way have the same signature", () => {
  const a = signatureOf({ wh: "who", cop: true, upos: "NOUN", caps: false }), b = signatureOf({ wh: "who", cop: true, upos: "NOUN", caps: false });
  assert.equal(a, b); assert.equal(a, "wh:who|cop|head:NOUN|bare|low");
  assert.notEqual(a, signatureOf({ wh: "who", cop: true, upos: "NOUN", hasDet: true })); assert.notEqual(a, signatureOf({ wh: "who", cop: true, upos: "PROPN", caps: true }));
});

test("REC: with no record the declared order stands; the record then moves a reading that was pushed back on behind the one that was not", () => {
  const sig = "wh:who|cop|head:NOUN|bare|low", entries = [];
  assert.deepEqual(orderReadings(["description", "name"], sig, bookOf([])), ["name", "description"], "the declared default order");
  const ans = (ref, reading) => entries.push(answeredEntry("t", ref, { sig, reading })), judged = (ref, v) => entries.push(judgedEntry("t", ref, v, "x"));
  for (const n of [1, 2, 3]) { ans(n, "name"); judged(n, "rejected"); }   // the name reading was pushed back on three times for asks like this
  ans(4, "description"); judged(4, "accepted");
  const book = bookOf(entries); assert.deepEqual(book.tally(sig, "name"), { accepted: 0, rejected: 3 }); assert.deepEqual(book.tally(sig, "description"), { accepted: 1, rejected: 0 });
  assert.deepEqual(orderReadings(["name", "description"], sig, book), ["description", "name"], "the record reorders");
  assert.deepEqual(orderReadings(["name", "description"], "wh:who|cop|head:PROPN|bare|cap", book), ["name", "description"], "a record about one signature says nothing about another");
});

test("the standing is the posterior mean with a uniform prior: never 0 or 1 on a thin record, and it needs no threshold", () => {
  assert.equal(scoreOf({ accepted: 0, rejected: 0 }), 0.5); assert.equal(scoreOf({ accepted: 3, rejected: 0 }), 0.8); assert.equal(scoreOf({ accepted: 0, rejected: 3 }), 0.2);
  assert.deepEqual(verdictOf(true), { verdict: "rejected", how: "pushed back" }); assert.deepEqual(verdictOf(false), { verdict: "accepted", how: "continued" });
  assert.deepEqual([...READINGS], ["held", "name", "description"]);
});

test("the log's last verdict for an answer wins, and a verdict for an answer that was never logged counts for nothing", () => {
  const sig = "s", e = [answeredEntry("t", 1, { sig, reading: "name" }), judgedEntry("t", 1, "rejected", "x"), judgedEntry("t", 1, "accepted", "x"), judgedEntry("t", 9, "accepted", "x")];
  assert.deepEqual(bookOf(e).tally(sig, "name"), { accepted: 1, rejected: 0 });
});

// ---- STIGMERGY: the rules about rules (META): traces, evaporation, promotion past a null, scouts
const trailOf = (sig, list) => { const e = []; list.forEach(([reading, v], i) => { e.push(answeredEntry("t", i + 1, { sig, reading })); e.push(judgedEntry("t", i + 1, v, "x")); }); return bookOf(e); };
test("M1 + M2: a push-back is an alarm (-1), going on reinforces (+1), and an older event weighs less as the signature is met again (2^(-age/n))", () => {
  const b = trailOf("s", [["name", "accepted"], ["name", "accepted"], ["name", "rejected"], ["description", "accepted"]]), st = strengths(b, "s");
  assert.ok(Math.abs(st.name - (2 ** (-3 / 4) + 2 ** (-2 / 4) - 2 ** (-1 / 4))) < 1e-9); assert.ok(Math.abs(st.description - 1) < 1e-9, "the newest event has full weight");
  assert.deepEqual(strengths(b, "never seen"), {});
});
test("M3: a rule is made only when the record beats its seeded shuffled null; too few judgments, one reading, or a mixed record make none", () => {
  const good = trailOf("s", [...Array(6).fill(["name", "accepted"]), ...Array(6).fill(["description", "rejected"])]), r = promote(good, "s", { seed: 7 });
  assert.equal(r.reading, "name"); assert.ok(r.p <= 0.025, `p ${r.p}`); assert.equal(r.judged, 12);
  assert.equal(promote(trailOf("s", [["name", "accepted"], ["description", "rejected"], ["name", "accepted"]]), "s", { seed: 7 }), null, "three judgments cannot beat the null");
  assert.equal(promote(trailOf("s", Array(8).fill(["name", "accepted"])), "s", { seed: 7 }), null, "one reading cannot be compared with another");
  const mixed = trailOf("s", [["name", "accepted"], ["description", "accepted"], ["name", "rejected"], ["description", "rejected"], ["name", "accepted"], ["description", "rejected"], ["name", "rejected"], ["description", "accepted"]]); assert.equal(promote(mixed, "s", { seed: 7 }), null);
  assert.deepEqual(promote(good, "s", { seed: 7 }), promote(good, "s", { seed: 7 }), "seeded: the same record and seed give the same answer");
  assert.equal(rulesOf(good, { seed: 7 }).length, 1);
});
test("M4: a rule is recomputed from the record, so a run of push-backs on its reading unmakes it", () => {
  const list = [...Array(6).fill(["name", "accepted"]), ...Array(6).fill(["description", "rejected"])]; assert.equal(promote(trailOf("s", list), "s", { seed: 7 })?.reading, "name");
  const after = [...list, ...Array(9).fill(["name", "rejected"])]; assert.notEqual(promote(trailOf("s", after), "s", { seed: 7 })?.reading, "name", "nine push-backs later the rule for name is gone");
});
test("M5: the rule's reading goes first, except when a seeded scout draw (probability 1/(n+2)) swaps the two leading readings; the same seed gives the same order", () => {
  const b = trailOf("s", [...Array(6).fill(["name", "accepted"]), ...Array(6).fill(["description", "rejected"])]);
  const orders = new Set(); for (let k = 0; k < 400; k++) orders.add(orderReadings(["description", "name"], "s", b, { seed: seedOf(`thread:${k}`) }).join(","));
  assert.deepEqual([...orders].sort(), ["description,name", "name,description"], "both orders occur: the colony keeps scouting");
  let scouts = 0; for (let k = 0; k < 4000; k++) if (orderReadings(["description", "name"], "s", b, { seed: seedOf(`t:${k}`) })[0] === "description") scouts++;
  assert.ok(Math.abs(scouts / 4000 - 1 / 14) < 0.02, `the scout share is about 1/(n+2) = 1/14, got ${scouts / 4000}`);
  assert.deepEqual(orderReadings(["description", "name"], "s", b, { seed: 5 }), orderReadings(["description", "name"], "s", b, { seed: 5 }));
  assert.deepEqual(orderReadings(["description", "name"], "s", b), ["name", "description"], "with no seed there are no scouts");
  assert.ok(rngOf(1)() !== rngOf(2)());
});
test("M6: the laws are declared with their reasons, and the panel's view gives each the numbers it now has", () => {
  assert.deepEqual(META.map((m) => m.id), ["M1", "M2", "M3", "M4", "M5", "M6"]); for (const m of META) assert.ok(m.law && m.why && m.name, m.id);
  const v = metaView(trailOf("s", [...Array(6).fill(["name", "accepted"]), ...Array(6).fill(["description", "rejected"])]), { seed: 7 });
  assert.equal(v.laws.length, 6); assert.match(v.laws[2].now, /1 rule made/); assert.match(v.laws[1].now, /s: halves every 12/); assert.match(v.laws[4].now, /s: 7%/); assert.equal(v.rules[0].reading, "name");
  assert.match(metaView(bookOf([]), { seed: 1 }).laws[2].now, /no rule made yet/); assert.match(metaView(bookOf([]), { seed: 1 }).laws[4].now, /no scouts until/);
  assert.deepEqual(orderReadings(["description", "name"], "never judged", bookOf([]), { seed: 3 }), ["name", "description"], "nothing judged: the declared order, no scout");
});

// ---- through a real thread, with stub givers: what a push-back on an answer a giver licensed does. The names appear nowhere in the code. Needs the real English priors (KHORA_PRIORS_DIR).
// (The source checkout's thread tests of a falsification loop, a DuckDuckGo door and whole-name readings of "who is x" tested a reply path that was not carried over; they are not here.)
let mk = null, openLog = null, skip = process.env.KHORA_PRIORS_DIR ? false : "set KHORA_PRIORS_DIR to the real priors (the loop rests on what the real reader marks)";
const PERSON = {
  "omega pixel": { id: "Q7", label: "Omega Pixel", description: "a made-up cricketer", candidates: [{ id: "Q7", label: "Omega Pixel", description: "a made-up cricketer" }, { id: "Q8", label: "Omega Pixel", description: "a made-up singer" }] },
  "sigma quill": { id: "Q5", label: "Sigma Quill", description: "a made-up actor", candidates: [{ id: "Q5", label: "Sigma Quill", description: "a made-up actor" }] },
};
if (!skip) try {
  const { makeThread } = await import("./thread.mjs"); ({ openLog } = await import("./record.mjs"));
  const know = { person: async (w) => PERSON[w] ?? { id: null, label: null, description: null, candidates: [] }, reference: async () => null, lookup: async () => ({ glosses: [] }), kindOf: async () => null };
  mk = (log = null) => makeThread({ hl: "http://127.0.0.1:1", know, getJson: async () => ({}), log, codeRouter: null, now: () => new Date("2026-11-24T12:00:00") });
} catch (e) { skip = `no reader here: ${String(e?.message ?? e).slice(0, 80)}`; }
const T = { skip };
const stepOf = (r, name) => (r.trace ?? []).find((x) => x.step === name);
const verdicts = async (log) => (await import("./record.mjs")).readKinds(log, ["outcome_verdict"]).map((e) => e.body.verdict);

test("a push-back on a giver's answer: it is withdrawn, the other candidate the person's words hold is the answer, the withdrawn one is not quoted again, and the verdict is on the log for the next thread", T, async () => {
  const log = openLog(), th = await mk(log), a = await th.turn("Who is Omega Pixel?");
  assert.match(a.text, /made-up cricketer/);
  const b = await th.turn("No, the singer."); assert.match(b.text, /^Okay, not Omega Pixel\. Omega Pixel: a made-up singer\./); assert.equal(stepOf(b, "disputed").rejected, "Q7");
  const c = await th.turn("Who is Omega Pixel?"); assert.doesNotMatch(c.text, /cricketer/, "the answer that was pushed back on is not given again");
  // KNOWN GAP, pinned so a change shows: the reader holds a giver's “Name: description.” line under a nominal referent, so the chosen candidate is not found again by name (upstream, referents-in-order)
  assert.equal(c.handled, false, c.text);
  assert.ok((await verdicts(log)).includes("rejected"));
  const d = th.discourse(); assert.equal(d.checks.find((x) => x.id === "K2").ok, true, JSON.stringify(d.checks));
  const rows = (await mk(log)).discourse().learned.rows; assert.ok(rows.some((r) => r.rejected >= 1), JSON.stringify(rows));
});

test("“That's wrong.” right after a giver's answer takes that answer back, not what the person told, and the same answer is not given again", T, async () => {
  const th = await mk(); await th.turn("Mina gave Jonathan a book.");
  assert.match((await th.turn("Who is Sigma Quill?")).text, /made-up actor/);
  const w = await th.turn("That's wrong."); assert.equal(w.type, "correction"); assert.ok(stepOf(w, "disputed"), JSON.stringify(w.trace)); assert.match(w.text, /set that aside/);
  assert.equal((await th.turn("Who gave Jonathan a book?")).text, "Mina.", "what was told stands");
  const again = await th.turn("Who is Sigma Quill?"); assert.doesNotMatch(again.text, /made-up actor/, again.text);
});

test("with no giver's answer just before it, “That's wrong.” takes back what the person told, as before; a question about “you” after an answer is not a push-back; going on counts for the answer", T, async () => {
  const th = await mk(); await th.turn("Mina gave Jonathan a book.");
  const w = await th.turn("That's wrong."); assert.match(w.text, /set aside what you told me/);
  assert.doesNotMatch((await th.turn("Who is Mina?")).text, /gave Jonathan a book/, "a sentence taken back is not quoted back");
  const log = openLog(), t2 = await mk(log); await t2.turn("Who is Sigma Quill?");
  const q = await t2.turn("Can you tell me the time?"); assert.ok(!stepOf(q, "disputed"), JSON.stringify(q.trace));
  assert.ok((await verdicts(log)).includes("accepted"));
});
