// The same through the real reader and janus's clause cutting. Needs KHORA_PRIORS_DIR, JANUS_HOME, PHAROS_REPO and FOLD_SUPPORT_AUX; skips without them.
import { test } from "node:test";
import assert from "node:assert/strict";
let ask = null, why = null;
try {
  const { rowsOfFor } = await import("../../Zenodotus/native/reading.js"), { referentsInOrder } = await import("../../Zenodotus/native/adapters/text/referents-in-order.mjs"), { yesNoReply } = await import("./yesno.mjs");
  const parser = await rowsOfFor("eng"); if (!process.env.JANUS_HOME) throw new Error("JANUS_HOME unset");
  const rowsOf = (t) => parser.rowsOf(t);
  ask = async (sentences, question) => { const parse = sentences.map((text, order) => ({ order, offset: 0, text, rows: rowsOf(text) })); return yesNoReply(question, { parse, cast: referentsInOrder(parse, {}), rowsOf }); };
  await ask(["Marco signed the lease."], "Did Marco sign the lease?");
} catch (e) { why = String(e?.message ?? e).slice(0, 160); ask = null; }
const T = { skip: ask ? false : `no reader here: ${why}` };
const said = async (sentence) => (await ask([sentence], "Did Marco sign the lease?"))?.trace[0].said;

test("stated: yes", T, async () => { assert.equal(await said("Marco signed the lease."), "yes"); });
test("denied: no", T, async () => { assert.equal(await said("Marco did not sign the lease."), "no"); });
test("possible: not settled", T, async () => { assert.equal(await said("Marco might have signed the lease."), "not settled"); });
test("a condition said by word order: not settled", T, async () => { assert.equal(await said("Had Marco signed the lease, Anna would have left."), "not settled"); });

// EVERY PART MUST BE IN ONE CLAIM. Wordings the fix was not built from; the first four were "Yes" before it.
const verdict = async (sentences, question) => (await ask(sentences, question))?.trace[0].said ?? "no reply";
const mail = ["Wen emailed the report to Ravi on Friday."], work = ["Lucia painted the fence and Dmitri painted the shed."];
test("another thing: not told", T, async () => { assert.equal(await verdict(work, "Did Lucia paint the house?"), "not told"); });
test("the other one's thing: not told", T, async () => { assert.equal(await verdict(work, "Did Lucia paint the shed?"), "not told"); });
test("another day: not told", T, async () => { assert.equal(await verdict(mail, "Did Wen email the report to Ravi on Saturday?"), "not told"); });
test("another thing sent: not told", T, async () => { assert.equal(await verdict(mail, "Did Wen email the invoice to Ravi?"), "not told"); });
test("what was said, whole or in part: yes", T, async () => {
  assert.equal(await verdict(work, "Did Dmitri paint the shed?"), "yes");
  assert.equal(await verdict(mail, "Did Wen email the report?"), "yes");
  assert.equal(await verdict(mail, "Did Wen email the report to Ravi on Friday?"), "yes");
});
test("turned round: not told, and said so", T, async () => { assert.match((await ask(["Hana called Joel."], "Did Joel call Hana?")).text, /other way round/); });
test("\"I\" and \"me\" are one being across sentences", T, async () => { assert.match((await ask(["Kai lent me a stapler."], "Did I lend Kai a stapler?")).text, /other way round/); });
