// The faults seen in the live chat on 2026-12-07, each fixed at the stage that made it. Needs the reader's priors (KHORA_PRIORS_DIR); skips without them.
import test from "node:test"; import assert from "node:assert/strict";
let makeThread = null, why = null;
try { ({ makeThread } = await import("./thread.mjs")); await makeThread({ hl: "http://127.0.0.1:1", know: null, codeRouter: null }); } catch (e) { why = String(e?.message ?? e).slice(0, 160); makeThread = null; }
const T = { skip: makeThread ? false : `no reader here: ${why}` };
const ask = async (told, q) => { const th = await makeThread({ hl: "http://127.0.0.1:1", know: null, codeRouter: null }); await th.turn(told); return th.turn(q); };

test("a date said any of these ways answers when", T, async () => {
  assert.equal((await ask("The hearing is set for May 12.", "When is the hearing?")).text, "For May 12.");
  assert.equal((await ask("The wedding is on June 3.", "When is the wedding?")).text, "On June 3.");
  assert.equal((await ask("The auction was moved to April 22.", "When is the auction?")).text, "To April 22.");
  assert.equal((await ask("The office is in Paris.", "Where is the office?")).text, "In Paris.");
});
test("a reported date is answered as a report, never as never told", T, async () => {
  assert.equal((await ask("The clerk emailed that the hearing is set for May 12.", "When is the hearing?")).text, "For May 12, as reported. You told me: “The clerk emailed that the hearing is set for May 12.”");
});
test("what was only possible, denied, or conditional does not answer", T, async () => {
  assert.equal((await ask("The hearing might be on May 12.", "When is the hearing?")).handled, false);
  assert.match((await ask("The hearing is not on May 12.", "When is the hearing?")).text, /^Nothing here says when\./);
  assert.doesNotMatch((await ask("In case the pump breaks, Dario will call the clerk.", "What broke?")).text, /^The pump/);
});
test("asked who, told only who not: the gap first, then what was told", T, async () => {
  assert.equal((await ask("Dario did not pay the rent.", "Who paid the rent?")).text, "Nothing here says who. It does say it was not Dario: “Dario did not pay the rent.”");
});
