// talk-reader.test.mjs — through the real reader: which messages call for talk, and which sentences of a model's draft are refused. Skips without the priors.
import { test } from "node:test";
import assert from "node:assert/strict";
import { shapeOf, refusal, bearsOn, talk, route } from "./talk.mjs";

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
test("refused: a claim after a warm opening; allowed: a feeling or a suggestion after one", T, () => {
  for (const s of ["That's cool, you'll need it for that project.", "How lovely, you grow your own vegetables."]) assert.ok(check(s, "Kai lent me a stapler"), s);
  for (const s of ["That's rough, you must be tired.", "Nice, you can use it tonight."]) assert.equal(check(s, "I made soup tonight"), null, s);
});
test("allowed: warmth, suggestions, questions", T, () => {
  for (const s of ["I don't have days of my own.", "I am not a person.", "I never sleep, but you should.", "I'm sorry to hear that.", "That sounds exhausting.", "I can help you word it.", "Try a short walk before bed.", "You might ask them what upset them.", "What happened today?", "I'm here if you want to talk."]) assert.equal(check(s), null, s);
});

// ---- WHAT THE MODEL IS HANDED (found 2026-12-08: a horse told of earlier came back in "how are you?", "how do I cook rice?" and "bye")
const told = ["Ingrid repainted her canoe in April."];
const history = [{ you: told[0], it: "Got it." }, { you: "Did Ingrid sell the canoe?", it: "Not that you've told me." }];
const given = (message, h = history) => bearsOn(rows(message), h, told);
const nothing = (m) => { const g = given(m); assert.deepEqual([g.history.length, g.told.length], [0, 0], m); };

test("on its own: nothing earlier is handed", T, () => {
  for (const m of ["How are you this evening?", "How's it going?", "How are things?", "Good afternoon!", "How do I descale a kettle?", "Any ideas for a picnic?", "I planted tulips today.", "My car broke down."]) nothing(m);
});
test("about something told: what was told and the earlier turns", T, () => {
  for (const m of ["Should she varnish it too?", "What do you think of Ingrid doing that?", "Any tips for the canoe?", "Why would they do that?"]) assert.deepEqual(given(m).told, told, m);
});
test("follows on: the last exchange only", T, () => {
  for (const m of ["Thanks, that helps.", "What do you make of it?"]) { const g = given(m); assert.deepEqual([g.history, g.told], [history.slice(-1), []], m); }
  const asked = [...history, { you: "I am bored.", it: "Would you like a riddle?", voice: "model" }];
  assert.deepEqual(given("Yes please.", asked).history, asked.slice(-1), "an answer to the chat's question");
  assert.deepEqual(given("Another one.", asked).history, asked.slice(-1), "a few words after the model's own talk");
});
test("asked about something of yours: about the program, by the marks", T, () => {
  for (const t of ["How was your weekend?", "What's your favourite season?", "Why is your name Fold?"]) assert.equal(shape(t), "about-me", t);
  for (const t of ["How was it?", "How do I make things go faster?", "Is this your final answer?"]) assert.notEqual(shape(t), "about-me", t);
});
// WHAT THE MARKS CANNOT SAY ("what's up?") THE MODEL IS ASKED, and only then. The stand-in says yes to everything it is asked, so what matters is when it is asked.
const asked = async (message, saidBefore = told) => { const put = []; const r = await route({ message, rows: rows(message), reply: { type: "relational", handled: true }, saidBefore, thought: async () => null, after: async (m) => { put.push(m); return true; } }); return { r, put }; };
test("a short question naming nothing may ask after the program; one about what was said never does", T, async () => {
  for (const m of ["What's cooking?", "All well?", "Keeping busy?", "How's it hanging?"]) assert.deepEqual((await asked(m)).r, { talk: "about-me" }, m);
  for (const m of ["How was it?", "Why did she paint it?", "Where is the canoe?", "Did Ingrid sell it?", "How is Marseille?", "Which of the seven bridges over that river is the oldest one?"]) assert.deepEqual((await asked(m)).put, [], m);
});
test("what talk() sends the model holds nothing it was not asked about; a draft keeps what it had", T, async () => {
  process.env.FOLD_MOUTH ||= "stand-in";
  const sent = async (message, shape) => { let out = ""; await talk({ message, shape, history, told, rowsOf: rows, split: (x) => [x], generate: async (m) => { out = m.map((x) => x.content).join(" "); return "Hello."; } }); return out; };
  for (const [m, sh] of [["How are you this evening?", "about-me"], ["Good afternoon!", "social"], ["How do I descale a kettle?", "advice"], ["I planted tulips today.", "told"]]) assert.ok(!(await sent(m, sh)).includes("canoe"), m);
  assert.ok((await sent("Any tips for the canoe?", "advice")).includes("canoe"));
  assert.ok((await sent("Write her a note.", "make")).includes("canoe"));
});

