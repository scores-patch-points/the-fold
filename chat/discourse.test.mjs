// discourse.test.mjs — the chat's theory of the discourse and its checks. The first part is PURE (a hand-made ledger, no priors); the last test runs a real thread and needs the real English priors (KHORA_PRIORS_DIR),
// because what the reader marks is what the checks rest on.
import test from "node:test"; import assert from "node:assert/strict"; import fs from "node:fs"; import os from "node:os"; import path from "node:path";
process.env.CHAT_PHAROS_DIR ||= fs.mkdtempSync(path.join(os.tmpdir(), "discourse-"));   // a test never writes to the owner's log
import { theoryOf, deltaOf, didOf, ANSWER_TYPES, SCHEMA } from "./discourse.mjs";

const snap = (o = {}) => ({ facts: 0, referents: 0, topic: null, asked: null, pending: null, withdrawn: 0, binding: null, told: 0, language: "eng", ...o });
let n = 0;
const turn = ({ message, act = "question", marks = [], aboutChat = false, reply = "Okay.", type = "answer", handled = true, steps = [], before = snap(), after = null, claimIds = [], words = null }) => ({ n: ++n, message, marks, aboutChat, words, act: { working: act, open: false, alternatives: [] }, reply: { text: reply, type, handled, gap: null, from: null }, steps, claimIds, before, after: after ?? before });
const fresh = () => { n = 0; };
const check = (d, id) => d.checks.find((c) => c.id === id);

test("a conversation with nothing wrong in it passes every check it can evaluate, and 'Noted.' twice is not 'the same answer again'", () => {
  fresh();
  const ledger = [turn({ message: "Mina lives in Rome.", act: "statement", reply: "Noted.", type: "read", after: snap({ facts: 1 }) }), turn({ message: "Who lives in Rome?", reply: "Mina.", before: snap({ facts: 1 }) }), turn({ message: "Pierre lives in Paris.", act: "statement", reply: "Noted.", type: "read", before: snap({ facts: 1 }), after: snap({ facts: 2 }) })];
  const d = theoryOf({ ledger, claims: [], claimsOn: true, state: snap({ facts: 2 }) });
  assert.equal(d.schema, SCHEMA); assert.equal(d.account.accounted, 3); assert.deepEqual(d.account.unaccounted, []);
  for (const c of d.checks) assert.equal(c.ok, true, `${c.id}: ${c.evidence}`);
});

test("K1: a message taken as 'something I can't place' is not accounted for, whatever marks it carries", () => {
  fresh();
  const d = theoryOf({ ledger: [turn({ message: "who is howard shore?" }), turn({ message: "no the musician", act: "fragment", marks: ["no_predicate"], reply: "I'm not sure what you mean.", type: "fragment", handled: false })], claimsOn: false });
  assert.equal(check(d, "K1").ok, false); assert.deepEqual(check(d, "K1").turns, [2]); assert.deepEqual(d.account.unaccounted, [2]);
});

test("K2 and K5: a push-back about 'you' that is only added to what is held changes nothing, and is stored as a fact about the world", () => {
  fresh();
  const ledger = [turn({ message: "who is X?", reply: "X: a cricketer.", type: "reference" }), turn({ message: "there's another one, you're wrong", act: "statement", aboutChat: true, reply: "Noted.", type: "read", after: snap({ facts: 1, referents: 1 }) })];
  const d = theoryOf({ ledger, claimsOn: false });
  assert.deepEqual(check(d, "K2").turns, [2]); assert.deepEqual(check(d, "K5").turns, [2]);
  assert.equal(d.loops[0].revised, false, "adding the message to what is held is not a revision"); assert.equal(d.loops[0].held, true);
});

test("K2 passes when the push-back withdrew a sentence, re-bound a pronoun or was itself a correction", () => {
  fresh();
  for (const after of [snap({ withdrawn: 1 }), snap({ binding: "she=Jordan" }), snap({ told: 1 })]) {
    const d = theoryOf({ ledger: [turn({ message: "He smiled.", act: "statement", type: "read", reply: "Noted." }), turn({ message: "no, I meant Jordan", marks: ["correction_mark"], act: "correction", type: "correction", after })], claimsOn: false });
    assert.equal(check(d, "K2").ok, true, JSON.stringify(after)); assert.equal(d.loops[0].revised, true);
  }
});

test("K4: an answer that was pushed back on is not given again, in its own words or inside another sentence; a different answer is fine", () => {
  const base = () => { fresh(); return [turn({ message: "who is X?", reply: "X: a cricketer.", type: "reference" }), turn({ message: "no, the musician", marks: ["correction_mark"], act: "correction", type: "correction", reply: "Okay.", after: snap({ withdrawn: 1 }) })]; };
  const same = theoryOf({ ledger: [...base(), turn({ message: "who is X the musician?", reply: "Wikidata says “X: a cricketer.”", type: "identity" })], claimsOn: false });
  assert.deepEqual(check(same, "K4").turns, [3]);
  const other = theoryOf({ ledger: [...base(), turn({ message: "who is X the musician?", reply: "X: a composer.", type: "reference" })], claimsOn: false });
  assert.equal(check(other, "K4").ok, true);
  assert.ok(ANSWER_TYPES.includes("reference") && !ANSWER_TYPES.includes("read"));
});

test("K3: an answer a giver licensed stays 'supported' after the next message pushes back on it: a failure when the claim book is read (a giver’s word stands as licensed), 'not evaluated' when it cannot be", () => {
  fresh();
  const ledger = [turn({ message: "who is X?", reply: "X: a cricketer.", type: "reference", claimIds: ["c1"] }), turn({ message: "no, the musician", marks: ["correction_mark"], act: "correction", type: "correction", after: snap({ withdrawn: 1 }) })];
  const claim = { id: "c1", label: "X: a cricketer", door: "given", standing: "licensed", assessed: { license: "a named giver's own record", basis: "a giver's description" } };
  assert.deepEqual(check(theoryOf({ ledger, claims: [claim], claimsOn: true }), "K3").turns, [1], "a giver's word is licensed, and still held after the push-back");
  assert.deepEqual(check(theoryOf({ ledger, claims: [{ ...claim, standing: "supported" }], claimsOn: true }), "K3").turns, [1]);
  for (const standing of ["suspended", "refuted", "unresolved"]) assert.equal(check(theoryOf({ ledger, claims: [{ ...claim, standing }], claimsOn: true }), "K3").ok, true, `a claim that is ${standing} is not held`);
  // an answer that only QUOTES the giver's claim (a later turn: “Wikidata says …”) rests on it too
  fresh(); const quoted = [turn({ message: "who is X?", reply: "X: a cricketer.", type: "reference", claimIds: ["c1"] }), turn({ message: "who is X the musician?", reply: "Wikidata says “X: a cricketer.”", type: "identity" }), turn({ message: "you're wrong", act: "statement", aboutChat: true, type: "read", reply: "Noted." })];
  assert.deepEqual(check(theoryOf({ ledger: quoted, claims: [claim], claimsOn: true }), "K3").turns, [2], "turn 2 quotes the claim and turn 3 pushes back on it");
  const off = check(theoryOf({ ledger, claims: [], claimsOn: false }), "K3"); assert.equal(off.ok, null); assert.equal(off.severity, "na"); assert.match(off.evidence[0], /not evaluated/);
});

test("K6 (a caution): a lookup that left out the next word, which the reader took for a content word, is shown with that word", () => {
  fresh();
  const words = [["who", "PRON"], ["is", "AUX"], ["howard", "PROPN"], ["shore", "ADJ"]];
  const lk = (searched) => turn({ message: "who is howard shore?", reply: "Howard: a cricketer.", type: "reference", words, steps: [{ step: "reference", giver: "Wikidata", searched, candidates: [] }] });
  assert.deepEqual(check(theoryOf({ ledger: [lk("Howard")], claimsOn: false }), "K6").turns, [1]); assert.equal(check(theoryOf({ ledger: [lk("Howard")], claimsOn: false }), "K6").severity, "warn");
  fresh(); assert.equal(check(theoryOf({ ledger: [lk("howard shore")], claimsOn: false }), "K6").ok, true, "the whole name was used");
  fresh(); const det = [["who", "PRON"], ["is", "AUX"], ["howard", "PROPN"], ["the", "DET"], ["musician", "NOUN"]];
  assert.equal(check(theoryOf({ ledger: [turn({ message: "who is howard the musician", reply: "x", type: "reference", words: det, steps: [{ step: "reference", searched: "Howard" }] })], claimsOn: false }), "K6").ok, true, "a determiner after the name does not belong to it");
});

test("the words: what moved in the stocks, and what the chat did, are said plainly", () => {
  assert.deepEqual(deltaOf(snap(), snap({ facts: 2, topic: "Howard", withdrawn: 1 })), ["+2 sentences held", "focus: none → Howard", "+1 sentence set aside"]);
  assert.deepEqual(deltaOf(snap(), snap()), []);
  assert.match(didOf({ steps: [{ step: "reference", giver: "Wikidata", searched: "Howard", out: "Howard", chosen: "Q1", candidates: ["a", "b"] }] })[0], /looked up “Howard” in Wikidata: 2 hits, took Howard \(Q1\)/);
  assert.deepEqual(didOf({ steps: [], reply: { type: "read" } }), ["read it into the thread as something you told me"]);
});

// ---- through a real thread
let mk = null, skip = process.env.KHORA_PRIORS_DIR ? false : "set KHORA_PRIORS_DIR to the real priors (the checks rest on what the real reader marks)";
if (!skip) try { const { makeThread } = await import("./thread.mjs"); mk = () => makeThread({ hl: "http://127.0.0.1:1", know: null, codeRouter: null }); } catch (e) { skip = `no reader here: ${String(e?.message ?? e).slice(0, 80)}`; }

// (The source checkout also replays an exchange through its falsification reply path and an opening-no mark that were not carried over; that test is not here. outcomes.test.mjs tests a push-back through this thread.)

test("a plain exchange through a real thread is accounted for, turn by turn", { skip }, async () => {
  const th = await mk(); await th.turn("Mina gave Jonathan a book. She lives in the village."); await th.turn("Who lives in the village?"); await th.turn("Who sold Jonathan the book?");
  const d = th.discourse(); assert.equal(d.turns.length, 3); assert.equal(d.account.accounted, 3, JSON.stringify(d.checks.filter((c) => c.ok === false)));
  assert.match(d.turns[0].taken.label, /telling me/); assert.ok(d.turns[0].changed.some((x) => /sentences? held/.test(x))); assert.equal(d.turns[1].replied.text, "Mina.");
});
