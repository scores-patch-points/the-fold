// self-said.test.mjs — what the chat says it is follows what is running: it said "there is no language model in me" while one was wording its replies.
import { test } from "node:test";
import assert from "node:assert/strict";
import { selfText, helpText } from "./thread.mjs";

test("with a model: it is named, and never denied", () => {
  for (const t of [selfText("gemma2:2b"), helpText("gemma2:2b")]) { assert.match(t, /gemma2:2b/); assert.doesNotMatch(t, /no language model/); }
});
test("without a model: said so, and none is named", () => {
  for (const t of [selfText(null), helpText(null)]) { assert.match(t, /no language model/); assert.doesNotMatch(t, /gemma/); }
});
