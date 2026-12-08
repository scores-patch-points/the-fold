// reader-gap.test.mjs — a reader that did not load is said, never a crash (the chat answered "read0.rowsOf is not a function" to every message when
// PANINI_HOME was unset).
import { test } from "node:test";
import assert from "node:assert/strict";
import { unreadingThread } from "./thread.mjs";

test("every message gets the reason, and nothing is taken in", async () => {
  const th = unreadingThread("thread:x", "parser for eng did not load: set PANINI_HOME");
  const r = await th.turn("Rosa lent Ibrahim a ladder.");
  assert.equal(r.gap, "no_reader"); assert.match(r.text, /can't read/); assert.match(r.text, /PANINI_HOME/);
  assert.equal(th.state().sentences, 0);
});
