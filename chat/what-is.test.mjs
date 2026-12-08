// TYPED GAP, the English codec: "The Amount of Contracts row 2 is 250." is parsed with "2" detached from "row", so a row question is a gap, never another row's figure.
// "What is X": a qualified noun is found by its structure, however much else the chat has been told. Needs the English codec.
import test from "node:test"; import assert from "node:assert/strict";
process.env.CHAT_PHAROS_DIR ??= (await import("node:fs")).mkdtempSync((await import("node:path")).join((await import("node:os")).tmpdir(), "what-is-"));
const { makeThread } = await import("./thread.mjs");
const { rowsOfFor } = await import("../../Zenodotus/native/reading.js");
const reader = await rowsOfFor("eng"), skip = reader.gap ? `no English codec: ${reader.gap}` : false;
const TOLD = [
  "The name of my pet is Rupert.", "Priya booked the blue room.", "My locker code is Zanzibar-4471.", "The Amount of Contracts row 1 is 100.",
  "The Amount of Contracts row 2 is 250.", "The vendor sent the invoice on Monday.", "The color of our fence is green.", "My dentist's address is 12 Elm Street.",
];
const th = skip ? null : await makeThread({ hl: "http://127.0.0.1:1", know: null, codeRouter: null, getJson: async () => { throw new Error("offline"); } });
if (th) for (const t of TOLD) await th.say(t);
const ask = async (q) => String((await th.turn(q))?.text ?? "");

for (const [q, want, not] of [
  ["What is the name of my pet?", "Rupert"], ["What is my locker code?", "Zanzibar-4471"], ["What is the color of our fence?", "green"], ["What is my dentist's address?", "Elm"],
]) test(`answered among other sentences: ${q}`, { skip }, async () => { const t = await ask(q); assert.ok(t.includes(want), t); if (not) assert.ok(!t.includes(not), t); });

for (const [q, never] of [
  ["What is the name of my boat?", "Rupert"], ["What is my safe code?", "Zanzibar"], ["What is the Amount of Contracts row 7?", "is 100"], ["What is the Amount of Contracts row 1?", "is 250"], ["What is the Amount of Contracts row 2?", "is 100"], ["What is the color of our door?", "green"],
]) test(`not answered with a neighbour: ${q}`, { skip }, async () => { const t = await ask(q); assert.ok(!t.includes(never), t); });

// a note whose title names the thing and whose body is only the value, told as "title: value."
test("a titled value is found under its title", { skip }, async () => {
  const t2 = await makeThread({ hl: "http://127.0.0.1:1", know: null, codeRouter: null, getJson: async () => { throw new Error("offline"); } });
  for (const x of ["the name of my pet: Rupert.", "my locker code: Zanzibar-4471.", "Priya booked the blue room.", "my wifi password: correct-horse-9."]) await t2.say(x, { given: "your file" });
  for (const [q, want] of [["What is the name of my pet?", "Rupert"], ["what's the name of my pet?", "Rupert"], ["What is my locker code?", "Zanzibar-4471"], ["What is my wifi password?", "correct-horse-9"]]) assert.ok(String((await t2.turn(q)).text).includes(want), q + " -> " + (await t2.turn(q)).text);
});
