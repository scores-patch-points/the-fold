// variants.test.mjs — a shortcut is read through the dictionary; an interjection or a common word is left; the dictionary is asked once.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readThrough, meant } from "./variants.mjs";
const D = { wat: { en: [{ partOfSpeech: "Pronoun", definitions: [{ definition: "<i>Alternative spelling of</i> what." }] }] }, w: { en: [{ partOfSpeech: "Noun", definitions: [{ definition: "Abbreviation of win." }] }, { partOfSpeech: "Preposition", definitions: [{ definition: "Abbreviation of with." }] }] },
  yo: { en: [{ partOfSpeech: "Interjection", definitions: [{ definition: "A greeting." }] }, { partOfSpeech: "Determiner", definitions: [{ definition: "Pronunciation spelling of your." }] }] } };
test("read through, kept, and left alone", async () => {
  let asked = 0; const lookup = async (w) => (asked++, D[w] ?? null), kept = new Map(), memory = { recall: (k) => kept.get(k) ?? null, keep: (k, v) => kept.set(k, v) };
  const seen = (w) => (["was", "his", "deal", "the", "horse"].includes(w) ? 100 : 0);
  const r = await readThrough("wat was his deal w the horse", { seen, lookup, memory });
  assert.equal(r.text, "what was his deal with the horse?"); assert.deepEqual(r.changed, [["wat", "what"], ["w", "with"]]);
  const before = asked; await readThrough("wat w", { seen, lookup, memory }); assert.equal(asked, before);
  assert.equal(await meant("yo", { lookup }), null);
});

// Moved here from Zenodotus (wiktionary-definition.test.mjs): `meant` is the chat's reading of a pack's entry.
test("a short form is read through by the target the pack names", async () => {
  const { definitionOf } = await import("../../Zenodotus/native/adapters/text/wiktionary-definition.mjs");
  const PACK = { wat: [{ pos: "noun", senses: [{ gloss: "A Buddhist temple.", of: null }] }, { pos: "pron", senses: [{ gloss: null, of: "what" }] }],
    yo: [{ pos: "intj", senses: [{ gloss: "A greeting.", of: null }] }, { pos: "det", senses: [{ gloss: null, of: "your" }] }],
    odd: [{ pos: "pron", senses: [{ gloss: null, of: "[[year]]" }] }] };
  const ask = async (forms) => ({ results: Object.fromEntries(forms.map((f) => [f, PACK[f] ?? null])) });
  const lookup = (w) => definitionOf(w, { ask });
  assert.equal(await meant("wat", { lookup }), "what");
  assert.equal(await meant("yo", { lookup }), null);
  assert.equal(await meant("odd", { lookup }), null);
});
