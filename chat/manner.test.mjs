// manner.test.mjs — only the nearest few go in; prohibitions, tool talk and long sentences never do.
import { test } from "node:test";
import assert from "node:assert/strict";
import { manner, usable, DIALS } from "./manner.mjs";
const persona = { name: "Claude", path: "p", instructions: [{ text: "Claude uses a warm tone." }, { text: "Claude never lies.", negative: true }, { text: "Claude should use the search tool." }, { text: "Claude " + "x".repeat(300) }, { text: "Claude asks a gentle question." }, { text: "Claude formats tables well." }, { text: "Claude keeps replies short." }] };
test("selection", async () => {
  assert.equal(usable(persona).length, 4);
  const embed = async (xs) => xs.map((x) => (x.includes("table") ? [-1, 0] : [x.includes("warm") || x.includes("gentle") || x.startsWith("How") ? 1 : 0.2, 0.1]));
  const r = await manner({ persona, kind: "told", message: "today was rough", embed });
  assert.equal(r.lines.length, DIALS.keep); assert.ok(r.lines[0].startsWith("you ")); assert.ok(!r.lines.join(" ").includes("tables"));
});
