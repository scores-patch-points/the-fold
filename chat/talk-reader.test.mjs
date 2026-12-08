// talk-reader.test.mjs — through the real reader: which messages call for talk, and which sentences of a model's draft are refused. Skips without the priors.
import { test } from "node:test";
import assert from "node:assert/strict";
import { shapeOf, refusal } from "./talk.mjs";

let rows = null, why = null;
try { const { rowsOfFor } = await import("../../Zenodotus/native/reading.js"); const p = await rowsOfFor("eng"); rows = (t) => p.rowsOf(t); rows("Hello there."); }
catch (e) { why = String(e?.message ?? e).slice(0, 140); rows = null; }
const T = { skip: rows ? false : `no reader here: ${why}` };
const shape = (t) => shapeOf(rows(t));

test("made or done", T, () => {
  for (const t of ["Draft a note to my neighbour about the fence.", "Write a limerick about a heron.", "Can you reword this so it sounds kinder?", "Tell me a story about a lighthouse.", "Make it shorter."]) assert.equal(shape(t), "make", t);
});
test("what to do", T, () => {
  for (const t of ["What should I plant in a shady bed?", "How do I get a wine stain out?", "My bike keeps slipping gears. Any ideas?", "How can I calm down before a flight?"]) assert.equal(shape(t), "advice", t);
});
test("about the program", T, () => {
  for (const t of ["Are you a human?", "Which model are you running?"]) assert.equal(shape(t), "self", t);
  assert.equal(shape("Can you browse the web?"), "reach");
  assert.equal(shape("What can you do?"), "help");
  assert.equal(shape("Do you enjoy gardening?"), "about-me");
});
test("asked of a source or of what was told: no talk called for", T, () => {
  for (const t of ["Tell me about the Aswan Dam.", "Who wrote Beloved?", "Where did I park?", "What did Hana give Joel?", "Why do cats purr?"]) assert.equal(shape(t), null, t);
});
const check = (sentence, said = "", names = []) => refusal(rows(sentence), { said: new Set(said.toLowerCase().split(" ")), names: new Set(names), shape: "social" });
test("refused: a life of its own", T, () => {
  for (const s of ["I love gardening too.", "I went to Lisbon last year.", "I am a big fan of jazz.", "My sister does the same."]) assert.ok(check(s), s);
});
test("refused: a fact with a name or figure nobody gave, or a claim about the person", T, () => {
  for (const s of ["The Eiffel Tower was built in 1889.", "Honey bees visit about 2000 flowers a day.", "You bought a new car yesterday."]) assert.ok(check(s), s);
  assert.ok(check("Tamsin hates early mornings.", "my friend Tamsin moved", ["tamsin"]));
});
test("allowed: warmth, suggestions, questions", T, () => {
  for (const s of ["I don't have days of my own.", "I am not a person.", "I never sleep, but you should.", "I'm sorry to hear that.", "That sounds exhausting.", "I can help you word it.", "Try a short walk before bed.", "You might ask them what upset them.", "What happened today?", "I'm here if you want to talk."]) assert.equal(check(s), null, s);
});
