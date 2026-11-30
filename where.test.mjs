// native/chat/where.test.mjs — "where we are" is a projection of the log: rebuilt from the log it is the same, a tie binds nobody, and a revision takes a statement back.
//   node --test native/chat/where.test.mjs
import test from "node:test"; import assert from "node:assert/strict";
import fs from "node:fs"; import os from "node:os"; import path from "node:path";
import { makeProjection } from "./where.mjs";

const turn = (n, said, extra = {}) => ({ kind: "turn", body: { n, said, kind: "answer", handled: true, about: [], ...extra } });
const mention = (at, name, cls, part = "answered", outside = true) => ({ kind: "mention", body: { at, name, cls, part, outside } });

test("the one a giver named stands for “he” until someone else stands as high; a tie binds nobody", () => {
  const w = makeProjection();
  w.apply(mention(1, "Leo Tolstoy", "m")); w.apply(turn(1, "Who is Leo Tolstoy?"));
  assert.equal(w.focus("m")?.name, "Leo Tolstoy"); assert.equal(w.focus("f"), null);
  w.apply(mention(2, "Charles Dickens", "m")); w.apply(mention(2, "Victor Hugo", "m")); w.apply(turn(2, "Who were they?"));
  assert.equal(w.focus("m"), null, "two men named equally lately: neither is picked");
});

test("a short form and a full name are one, and someone only the speaker spoke of is left to the fold", () => {
  const w = makeProjection();
  w.apply(mention(1, "Leo Tolstoy", "m")); w.apply(turn(1, "Who is Leo Tolstoy?"));
  w.apply(mention(2, "Tolstoy", "m", "returned")); assert.equal(w.salient()[0].name, "Leo Tolstoy"); assert.equal(w.salient().length, 1);
  w.apply(turn(2, "Back to Tolstoy.")); w.apply(mention(3, "Tom", "m", "told", false)); w.apply(turn(3, "Tom lives in Rome.", { kind: "read" }));
  w.apply(mention(4, "Tom", "m", "told", false)); w.apply(turn(4, "Tom likes it.", { kind: "read" }));
  assert.equal(w.focus("m"), null, "the newest man is one only the speaker named: the fold's own binding answers for him");
});

test("a revision takes back, and an unanswered question stays open with its gap", () => {
  const w = makeProjection();
  w.apply(turn(1, "Mina gave Jonathan a book.", { kind: "read" })); w.apply({ kind: "revision", body: { at: 2, order: 0, was: "Mina gave Jonathan a book." } });
  w.apply(turn(2, "No, Lucy gave Jonathan the book.", { kind: "read" })); w.apply(turn(3, "Who is the president?", { handled: false, gap: "unknown_description", asked_as: "Who is the president?" }));
  assert.deepEqual([...w.withdrawn()], [0]);
  assert.deepEqual(w.snapshot().open, [{ asked: "Who is the president?", gap: "unknown_description" }]);
  assert.deepEqual(w.lastAsked(), { text: "Who is the president?" });
});

test("the projection rebuilt from the log is the one the conversation applied as it went", { skip: !fs.existsSync(process.env.PHAROS_HOME ?? new URL("../../../pharos", import.meta.url)) }, async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "where-")); process.env.CHAT_PHAROS_DIR = dir; process.env.KHORA_NO_PHAROS_GATE = "1";
  const { makeThread } = await import("./thread.mjs"), { openLog, readKinds } = await import("./record.mjs");
  const log = openLog(), thread = await makeThread({ hl: "http://127.0.0.1:1", log });
  for (const m of ["Mina gave Jonathan a book.", "Who gave Jonathan a book?", "No, Lucy gave Jonathan the book.", "What was my first question?"]) await thread.turn(m);
  const again = makeProjection(); again.rebuild(readKinds(log, ["turn", "mention", "revision"]).filter((e) => e.body.thread === thread.id));
  assert.deepEqual(again.snapshot(), thread.state().where);
  assert.equal(again.turns().length, 4);
});
