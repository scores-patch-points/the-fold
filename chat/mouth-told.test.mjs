// mouth-told.test.mjs — THE MODEL IS HANDED ONLY WHAT THE PERSON SAID. A sentence a source supplied, or one taken back, is not something "you told me"
// (found 2026-12-08: a looked-up sentence reached the model, which answered "I was told that they need a lot of space to grow"). A stand-in model records
// what it is handed. Needs the reader, janus, penelope and pharos; skips without them.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs"; import os from "node:os"; import path from "node:path"; import http from "node:http";

const handed = [];
const stub = http.createServer((req, res) => { let b = ""; req.on("data", (c) => { b += c; }); req.on("end", () => { try { handed.push(JSON.parse(b)); } catch { /* not a chat call */ } res.writeHead(200, { "content-type": "application/json" }); res.end(JSON.stringify({ message: { content: "I don't know." }, embeddings: [[1, 0], [0, 1]] })); }); });
await new Promise((ok) => stub.listen(0, "127.0.0.1", ok)); stub.unref();
process.env.FOLD_MOUTH = "stand-in"; process.env.FOLD_MOUTH_URL = `http://127.0.0.1:${stub.address().port}`; delete process.env.FOLD_SECOND_EYE;
process.env.CHAT_PHAROS_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "mouth-told-"));
const getJson = async () => ({ query: { search: [{ title: "Marram grass" }], pages: { 1: { title: "Marram grass", extract: "Marram grass needs a lot of space to grow." } } } });

let make = null, why = null;
try {
  if (!process.env.PENELOPE_HOME || !process.env.JANUS_HOME) throw new Error("PENELOPE_HOME or JANUS_HOME unset");
  const { makeThread } = await import("./thread.mjs");
  make = () => makeThread({ hl: "http://127.0.0.1:1", know: null, codeRouter: null, getJson });
  await make();
} catch (e) { why = String(e?.message ?? e).slice(0, 140); make = null; }
const T = { skip: make ? false : `not available here: ${why}` };
const prompts = () => handed.flatMap((x) => (x.messages ?? []).map((m) => m.content)).join("\n");

test("a source's sentence is never handed to the model as something told", T, async () => {
  const th = await make(); await th.turn("/wiki Marram grass"); await th.turn("My neighbour planted some by the gate.");
  handed.length = 0; await th.turn("Does it like shade?");
  assert.ok(!prompts().includes("needs a lot of space"), `the model was handed a source's sentence:\n${prompts().slice(0, 600)}`);
});

test("a sentence taken back is not handed to the model either", T, async () => {
  const th = await make(); await th.turn("Olu sold the kayak."); await th.turn("Forget that.");
  handed.length = 0; await th.turn("Who bought the canoe?");
  assert.ok(!prompts().includes("Olu sold the kayak"), `the model was handed a withdrawn sentence:\n${prompts().slice(0, 600)}`);
});
