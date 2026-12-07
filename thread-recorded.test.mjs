// Pharos rule WRITES-TO-PHAROS: what the chat parses in a turn is on the record, by hash and never by its words, and marked degraded (rows, not the canonical read).
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs"; import os from "node:os"; import path from "node:path"; import { pathToFileURL } from "node:url";

const DIR = process.env.PHAROS = fs.mkdtempSync(path.join(os.tmpdir(), "thread-recorded-"));
let thread = null, P = null, why = null;
try {
  P = await import(pathToFileURL(path.join(process.env.PHAROS_HOME, "lib", "pharos.mjs")).href);
  thread = await (await import("./thread.mjs")).makeThread({ hl: "http://127.0.0.1:1", know: null, codeRouter: null });
} catch (e) { why = String(e?.message ?? e).slice(0, 160); thread = null; }
const reads = () => P.entries(P.open("Zenodotus", { dir: DIR })).filter((e) => e.body?.door === "native/chat/thread.mjs#makeThread");

test("a turn leaves one entry for what it parsed", { skip: thread ? false : `no reader here: ${why}` }, async () => {
  const before = reads().length;
  await thread.turn("Marco sold the zeppelin.");
  const now = reads();
  assert.equal(now.length, before + 1);
  assert.equal(now.at(-1).body.degraded, true); assert.ok(now.at(-1).body.texts >= 1);
  assert.doesNotMatch(JSON.stringify(now), /zeppelin/);
});
