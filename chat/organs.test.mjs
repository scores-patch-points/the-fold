// chat/organs.test.mjs — every organ answers its own asks and keeps quiet on everyone else's; the gate refuses one that talks too much.
import test from "node:test"; import assert from "node:assert/strict";
import { ORGANS, askOrgans, gate } from "./organs.mjs";
import { SANSCRIPT } from "./script-ask.mjs";
const reading = await import("../../Zenodotus/native/reading.js").catch(() => null);
const reader = reading ? await reading.rowsOfFor("eng").catch(() => null) : null;
const skip = reader ? false : "the English reader is not in this checkout";
const now = new Date("2026-12-08T12:00:00"), rowsOf = (s) => reader.rowsOf(s) ?? [];

const ANSWERS = {
  when: [["What day is it in 3 weeks?", "Tuesday, December 29, 2026."], ["What day of the week was July 20, 1969?", "July 20, 1969 was a Sunday."]],
  script: [["How do you write dharma in Devanagari?", "धर्म (reading “dharma” as IAST; if a sound needs a dot or a long mark, type it, as in kṛṣṇa)."], ["Can you convert kṛṣṇa into Devanagari script?", "कृष्ण (reading “kṛṣṇa” as IAST)."], ["Transliterate धर्म to IAST.", "dharma."], ["Can you write the Sanskrit word vṛkṣa in Devanagari?", "वृक्ष (reading “vṛkṣa” as IAST)."]],
};
const QUIET = ["Who writes in Devanagari?", "I write in Devanagari.", "I write dharma in Devanagari every day.", "How do you write dharma in Tamil?", "I write in a notebook.", "She converted the garage into an office.", "Write a poem in the morning.", "What was the date of the French Revolution?", "Put the cat in the box.", "What is 15% of 80?", "Who is the president?"];

test("each organ answers its own asks and no other organ's", { skip: skip || (SANSCRIPT.on ? false : SANSCRIPT.why) }, () => {
  for (const o of ORGANS) {
    const others = Object.entries(ANSWERS).filter(([id]) => id !== o.id).flatMap(([, list]) => list.map(([q]) => q));
    const r = gate(o.read, { answers: ANSWERS[o.id], quiet: [...others, ...QUIET], rowsOf, ctx: { now } });
    assert.deepEqual(r, { pass: true, said: ANSWERS[o.id].length, of: ANSWERS[o.id].length, spoke: [], threw: null }, o.id);
  }
});
test("a request that points instead of giving the word asks for it", { skip }, () => { for (const q of ["Write my name in Devanagari.", "Write the word of the day in Devanagari."]) assert.equal(askOrgans(rowsOf(q), { now }).made?.gap, "which_text", q); });
test("every parser says what it recognised and what it leaves; the one that accounts for all of it is steered to", { skip }, () => {
  const { steering, made } = askOrgans(rowsOf("What day is it in 3 weeks?"), { now });
  assert.equal(made.organ, "when"); assert.equal(steering.chosen.parser, "when"); assert.equal(steering.chosen.leaves, 0);
  const other = askOrgans(rowsOf("I bought a blender 3 weeks ago."), { now });
  assert.equal(other.made, null); const w = other.steering.readings.find((r) => r.parser === "when"); assert.deepEqual(w.found.offset, { n: -3, unit: "week" }); assert.ok(w.removes > 0 && w.leaves > 0);
});
test("the gate refuses a candidate that answers everything, and one that breaks", { skip }, () => {
  const loud = gate(() => ({ ok: true, text: "Sunday." }), { answers: [["What day?", "Sunday."]], quiet: ["Who is the president?"], rowsOf });
  assert.equal(loud.pass, false); assert.deepEqual(loud.spoke, ["Who is the president?"]);
  assert.equal(gate(() => { throw new Error("boom"); }, { answers: [["What day?", "Sunday."]], rowsOf }).threw, "boom");
});
