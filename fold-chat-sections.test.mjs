// The section writer, with no model: what it hands over, what it refuses, and that nothing handed over is lost.
import test from "node:test";
import assert from "node:assert/strict";
import { ASKS, DEFAULT_VARIANT, noteFor, referee, settle, writeParagraph, groupsOf } from "./fold-chat-sections.js";
import { makeDoor } from "./fold-chat-gary.js";

const ADAMS = "John Adams succeeded George Washington as president in 1797.";
const TREATY = "The Treaty of Westphalia was signed in 1648 and ended the Thirty Years' War.";
const DOLPHIN = "Dolphins use echolocation to find fish in murky water.";

test("Gary has nothing to say against any wording the writer hands over", () => {
  const door = makeDoor();
  for (const ask of Object.values(ASKS)) {
    const note = noteFor([DOLPHIN, ADAMS], { topic: "the sea", variant: { ...DEFAULT_VARIANT, ask, lead: true, anchor: true }, before: TREATY });
    const read = door.hand([{ role: "user", content: note }], { material: 2, record: false });
    assert.deepEqual(read.findings.map((f) => f.rule), [], ask);
  }
});

test("the context is flat: the note is the same size for the first paragraph and the thirtieth", async () => {
  const sizes = [];
  const complete = async (messages) => { sizes.push(messages.map((m) => m.content).join("").length); return ""; };
  for (let i = 0; i < 30; i++) await writeParagraph([DOLPHIN, ADAMS], { before: DOLPHIN.repeat(i), complete });
  assert.equal(new Set(sizes).size, 1);
});

test("the referee keeps a fair rewording", () => {
  assert.equal(referee("In 1797, John Adams succeeded George Washington as president.", [ADAMS]).ok, true);
  assert.equal(referee("To find fish in murky water, dolphins use echolocation.", [DOLPHIN]).ok, true);
});

test("the referee refuses a negation, a changed name, a changed figure and an added clause", () => {
  for (const [bad, from] of [
    ["John Adams did not succeed George Washington as president in 1797.", ADAMS],
    ["John Adams succeeded Thomas Jefferson as president in 1797.", ADAMS],
    ["The Treaty of Westphalia was signed in 1658 and ended the Thirty Years' War.", TREATY],
    ["Dolphins use echolocation to find fish in murky water, a skill they teach to humans.", DOLPHIN],
  ]) assert.equal(referee(bad, [from]).ok, false, bad);
});

test("KNOWN GAP, pinned: a word-for-word swap of who did what still passes (the reader's roles are what would catch it)", () => {
  assert.equal(referee("Fish use echolocation to find dolphins in murky water.", [DOLPHIN]).ok, true);
});

test("with no reply, every handed sentence is set down as written, in order", () => {
  const out = settle("", [ADAMS, TREATY, DOLPHIN]);
  assert.deepEqual(out.lines.map((l) => [l.text, l.quoted, l.from]), [[ADAMS, true, [0]], [TREATY, true, [1]], [DOLPHIN, true, [2]]]);
});

test("a refused sentence is never shown, and the sentence it spoiled is set down in its place", () => {
  const out = settle("In 1797, John Adams succeeded George Washington as president. Dolphins never use echolocation.", [ADAMS, DOLPHIN]);
  assert.deepEqual(out.lines.map((l) => [l.text, l.quoted]), [["In 1797, John Adams succeeded George Washington as president.", false], [DOLPHIN, true]]);
  assert.equal(out.cut.length, 1);
});

test("the same thing said twice is kept once", () => {
  const once = "To find fish in murky water, dolphins use echolocation.";
  const out = settle(`${once} ${DOLPHIN}`, [DOLPHIN]);
  assert.deepEqual(out.lines.map((l) => l.text), [once]);
});

test("a model that fails leaves the sources' own words", async () => {
  const out = await writeParagraph([ADAMS], { complete: async () => { throw new Error("out of memory"); } });
  assert.deepEqual(out.lines.map((l) => l.text), [ADAMS]);
  assert.equal(out.failed, "out of memory");
});

test("groups keep the order, and a lone last sentence joins the group before", () => {
  assert.deepEqual(groupsOf([1, 2, 3, 4, 5, 6, 7], 3), [[1, 2, 3], [4, 5, 6, 7]]);
  assert.deepEqual(groupsOf([1], 3), [[1]]);
});

test("a linking word the sources did not have is a claim of its own, and is refused", () => {
  const two = ["Ada did not have a relationship with her father.", "He died in April 1824 when she was eight years old."];
  assert.equal(referee("Ada did not have a relationship with her father, as he died in April 1824 when she was eight years old.", two).ok, false);
  assert.equal(referee("Ada did not have a relationship with her father, and he died in April 1824 when she was eight years old.", two).ok, true);
});

test("the note's opening line said back is not printed", () => {
  const out = settle(`This is about dolphins. ${DOLPHIN}`, [DOLPHIN], { topic: "dolphins" });
  assert.deepEqual(out.lines.map((l) => [l.text, l.quoted]), [[DOLPHIN, true]]);
});
