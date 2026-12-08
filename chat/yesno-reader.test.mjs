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
