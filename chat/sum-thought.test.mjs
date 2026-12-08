// sum-thought.test.mjs — a proposed sum is used only if its numbers are the question's own.
import { test } from "node:test";
import assert from "node:assert/strict";
import { sound, written, sumThought } from "./sum-thought.mjs";

test("the question's numbers, all of them and no others", () => {
  assert.ok(sound("3 * 40", [3, 40]));
  assert.ok(sound("90 * (1 + 20/100) / 4", [90, 4, 20]));
  assert.ok(sound("90 * 1.2 / 4", [90, 4, 20]));
  assert.ok(!sound("3 * 45", [3, 40]), "an invented number");
  assert.ok(!sound("3 * 3", [3, 40]), "a number dropped");
  assert.ok(!sound("process.exit(1)", [1, 2]), "anything but arithmetic");
});
test("numbers are read out of an expression", () => { assert.deepEqual(written("(12.5+7)*3"), [12.5, 7, 3]); });
test("a model's sum that does not match is not used", async () => {
  process.env.FOLD_MOUTH = "stand-in";
  const rows = [{ upos: "NUM", form: "3" }, { upos: "NUM", form: "40" }];
  assert.equal(await sumThought("3 at 40?", rows, { generate: async () => '{"expression":"3*41"}' }), null);
  assert.equal(await sumThought("3 at 40?", rows, { generate: async () => '{"expression":"3*40"}' }), "3*40");
  delete process.env.FOLD_MOUTH;
});
