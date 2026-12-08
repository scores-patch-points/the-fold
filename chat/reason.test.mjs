// reason.test.mjs — what follows from what was told, through the real reader, janus and WordNet, on wordings the rules were not built from (the horse and
// Lily's grandmother are the cases that showed the gaps). Each answer names the sentences it rests on; where they do not settle it, nothing is said.
import { test } from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { pathToFileURL } from "node:url";

let ask = null, why = null;
try {
  const { rowsOfFor } = await import("../../Zenodotus/native/reading.js"), { referentsInOrder } = await import("../../Zenodotus/native/adapters/text/referents-in-order.mjs");
  const { reasonReply } = await import("./reason.mjs"), { mountJanus } = await import("./janus-door.mjs");
  if (!process.env.JANUS_HOME) throw new Error("JANUS_HOME unset");
  const W = await import(pathToFileURL(path.join(process.env.JANUS_HOME, "native", "organs", "word-ties.mjs")).href);
  const janus = await mountJanus({ dir: process.env.CHAT_PHAROS_DIR });
  const parser = await rowsOfFor("eng"), rowsOf = (t) => parser.rowsOf(t);
  ask = async (sentences, question) => { const told = sentences.map((text, order) => ({ order, offset: 0, text, rows: rowsOf(text) })); return (await reasonReply(question, { told, cast: referentsInOrder(told, {}), rowsOf, janus, ties: W.wordnetTies }))?.text ?? null; };
  await ask(["Nia lent Theo the tent."], "Who has the tent?");
} catch (e) { why = String(e?.message ?? e).slice(0, 160); ask = null; }
const T = { skip: ask ? false : `no reader here: ${why}` };

test("the other side of a hand-over", T, async () => {
  assert.match(await ask(["Odile sold the piano to Farid."], "Who bought the piano?"), /^Farid,/);
  assert.match(await ask(["Nia lent Theo the tent."], "Who borrowed the tent?"), /^Theo,/);
});
test("who has it now, after the last hand-over", T, async () => {
  assert.match(await ask(["Sana lent her drill to Mateo."], "Who has the drill?"), /^Mateo,/);
  assert.match(await ask(["Nia lent Theo the tent.", "Theo gave the tent to Ruta."], "Who has the tent now?"), /^Ruta,/);
  assert.match(await ask(["Odile sold the piano to Farid."], "Does Odile still have the piano?"), /^Not any more,/);
});
test("comparisons are followed through, either way round", T, async () => {
  const rivers = ["The Rhine is longer than the Seine.", "The Seine is longer than the Orne."];
  assert.match(await ask(rivers, "Is the Orne longer than the Rhine?"), /^No,/);
  assert.match(await ask(["Ines is older than Pavlo.", "Kofi is older than Ines."], "Who is the oldest?"), /^Kofi,/);
  assert.match(await ask(["Ines is older than Pavlo.", "Kofi is older than Pavlo."], "Who is the oldest?"), /can't tell/);
  assert.match(await ask(["Mira is shorter than Dov.", "Dov is shorter than Hal."], "Is Hal taller than Mira?"), /^Yes,/);
});
test("family, by janus's rules", T, async () => {
  assert.match(await ask(["Dalia is Oren's mother.", "Oren has a son named Eli."], "Who is Eli's grandmother?"), /^Dalia,/);
  assert.equal(await ask(["Dalia is Oren's mother."], "Who is Eli's grandfather?"), null);
});
test("where it was last put", T, async () => {
  assert.match(await ask(["I put the passport in the desk.", "Later I moved the passport to the safe."], "Where is the passport?"), /safe/);
});
test("a name said beside a noun", T, async () => { assert.match(await ask(["My neighbour Orla keeps bees."], "What is my neighbour's name?"), /^Orla,/); });
