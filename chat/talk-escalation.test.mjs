// talk-escalation.test.mjs — the call site: talk() asks chosenModel, masks and grades what the frontier is handed, runs generate under the chosen model,
// and a frontier message goes to the remote only when available. Evidence (the local layer produced nothing usable) can escalate after the fact.
import { test } from "node:test";
import assert from "node:assert/strict";
import { talk, chosenModel } from "./talk.mjs";
import { REMOTE } from "./remote-model.mjs";

const r = (form, lemma, upos) => ({ form, lemma: lemma ?? form, upos, feats: "", head: 0, deprel: "root", id: 1 });
const askedRows = [r("When", "when", "ADV"), r("did", "do", "AUX"), r("Mona", "Mona", "PROPN"), r("paint", "paint", "VERB"), r("?", "?", "PUNCT")];
const writeRows = [r("Write", "write", "VERB"), r("a", "a", "DET"), r("note", "note", "NOUN"), r("to", "to", "ADP"), r("Mona", "Mona", "PROPN"), r("about", "about", "ADP"), r("the", "the", "DET"), r("fence", "fence", "NOUN")];
const rowsFor = (m) => (String(m).includes("Write") ? writeRows : String(m) === "When did Mona paint it?" ? askedRows : []);

test("a frontier message goes to the remote masked and graded, and the reply comes back in real names", async () => {
  process.env.FOLD_MOUTH ||= "stand-in";
  let sent = null, ph = null;
  const res = await talk({ message: "Write a note to Mona about the fence", shape: "make", told: [], rowsOf: rowsFor, split: (x) => [x], generate: async (m) => { sent = m; ph = String(m.at(-1).content).match(/\bNAME_[a-hj-km-np-z2-9]{6}\b/)?.[0] ?? null; return `A note to ${ph}.`; }, available: async () => ({ ok: true }) });
  assert.equal(res.ok, true);
  assert.equal(res.model, REMOTE.name);
  assert.equal(res.layer, "frontier");
  assert.equal(res.grade.level, "masked");
  assert.equal(res.grade.leaks, 0);
  assert.ok(res.grade.masked >= 1);
  assert.equal(res.text, "A note to Mona.");
  assert.equal(JSON.stringify(sent).includes("Mona"), false, "the name did not leave");
  assert.ok(ph, "the placeholder stood in its place");
  assert.equal(sent[0].role, "system");
  assert.equal(sent.at(-1).role, "user");
});

test("an email in the message is masked by the de-id masker before anything is sent, and put back in the reply", async () => {
  process.env.FOLD_MOUTH ||= "stand-in";
  let sent = null, emailPh = null;
  const res = await talk({ message: "Write a note to Mona at ana@example.org about the fence", shape: "make", told: [], rowsOf: rowsFor, split: (x) => [x], generate: async (m) => { sent = m; emailPh = String(m.at(-1).content).match(/\bEMAIL_[a-hj-km-np-z2-9]{6}\b/)?.[0] ?? null; return `Sent to ${emailPh}.`; }, available: async () => ({ ok: true }) });
  assert.equal(res.ok, true);
  assert.equal(JSON.stringify(sent).includes("ana@example.org"), false, "the email did not leave");
  assert.equal(JSON.stringify(sent).includes("Mona"), false, "the name did not leave");
  assert.ok(emailPh, "the email placeholder stood in its place");
  assert.equal(res.text, "Sent to ana@example.org.");
  assert.equal(res.grade.level, "masked");
  assert.equal(res.grade.leaks, 0);
  assert.ok(res.grade.masked >= 2);
});

test("when the local layer produces nothing usable, the frontier may be asked; a frontier_unavailable choice is not retried", async () => {
  process.env.FOLD_MOUTH ||= "stand-in";
  let calls = 0;
  const res = await talk({ message: "Hello there", shape: "social", told: [], rowsOf: rowsFor, split: (x) => [x], generate: async () => { calls++; return calls === 1 ? "" : "Hello."; }, available: async () => ({ ok: true }) });
  assert.equal(res.ok, true);
  assert.equal(res.model, REMOTE.name);
  assert.equal(res.layer, "frontier");
  assert.equal(res.why, "local_failed");
  assert.equal(calls, 2);
  assert.equal(res.grade.level, "masked");
});

test("a local question never asks whether the remote is available", async () => {
  process.env.FOLD_MOUTH ||= "stand-in";
  let asked = 0;
  const pick = await chosenModel("When did Mona paint it?", askedRows, "stand-in", { available: async () => { asked++; return { ok: true }; } });
  assert.equal(asked, 0);
  assert.equal(pick.model, "stand-in");
  assert.equal(pick.layer, "local");
});
