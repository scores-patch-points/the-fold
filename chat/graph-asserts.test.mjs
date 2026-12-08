// The picture of who did what to whom draws only what was stated: not what might have happened, and not what was said not to have.
// Needs the reader's priors (KHORA_PRIORS_DIR); skips without them.
import { test } from "node:test";
import assert from "node:assert/strict";

let make = null, why = null;
try {
  const { makeThread } = await import("./thread.mjs");
  make = () => makeThread({ hl: "http://127.0.0.1:1", know: null, codeRouter: null, now: () => new Date("2026-11-23T14:51:00") });
  await make();
} catch (e) { why = String(e?.message ?? e).slice(0, 120); make = null; }
const T = { skip: make ? false : `no reader here: ${why}` };

async function arrows(story) {
  const th = await make(); await th.turn(story);
  const out = [];
  for (const b of th.engine.S.read.cast.referents) { const g = th.engine.egoGraph(th.engine.S.refByRef.get(b.ref)); out.push(...g.out.map((a) => `${g.center.label} ${a.verb} ${a.label}`)); }
  return out.join(" | ");
}

test("a stated act is drawn", T, async () => { assert.match(await arrows("Marco pushed Anna. Marco saw Anna."), /Marco pushed.* Anna/); });
test("a possible act is not drawn as one that happened", T, async () => { assert.doesNotMatch(await arrows("Marco might have pushed Anna. Marco saw Anna."), /Marco pushed/); });
test("a denied act is not drawn as one that happened", T, async () => { assert.doesNotMatch(await arrows("Marco never pushed Anna. Marco saw Anna."), /Marco pushed/); });
