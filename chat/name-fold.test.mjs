// name-fold.test.mjs — candidates stay apart; a passage is placed only where it points to one; answer when one gathers more than the rest, else ask.
import { test } from "node:test";
import assert from "node:assert/strict";
import { titledName, fold, nameReply } from "./name-fold.mjs";

const w = (id, form, lemma, upos, head, deprel) => ({ id, form, lemma, upos, head, deprel });
const rows = [w(1, "who", "who", "PRON", 4, "nsubj"), w(2, "is", "be", "AUX", 4, "cop"), w(3, "king", "king", "NOUN", 4, "nmod:desc"), w(4, "Leopold", "Leopold", "PROPN", 0, "root")];
const people = [{ id: "Q1", label: "Leopold I of Belgium", description: "first king of the Belgians", numeral: "I", intro: "Coburg" }, { id: "Q2", label: "Leopold II of Belgium", description: "second king of the Belgians", numeral: "II", intro: "He held the Congo." }];
// the log refuses a value that is undefined: so does this stand-in
const whole = (v, at = "") => { assert.notEqual(v, undefined, `undefined at ${at}`); if (v && typeof v === "object") for (const [k, x] of Object.entries(v)) whole(x, k); return v; };
const p = (text, numeral = null) => ({ file: "a.txt", text, numeral });

test("the frame, the placing and the unplaced", () => {
  assert.deepEqual(titledName(rows), { title: "king", name: "Leopold" });
  assert.equal(titledName(rows.filter((r) => r.id !== 3)), null);
  const f = fold(people, [p("King Leopold in the Congo"), p("King Leopold II said", "II"), p("King Leopold of Coburg"), p("King Leopold of the Belgians"), p("King Leopold I of the Congo", "I")], "Leopold");
  assert.deepEqual(f.people.map((c) => [c.id, c.placed]), [["Q1", 2], ["Q2", 2]]); assert.equal(f.unplaced, 1, "the shared words place nothing");
});

test("answered when one gathers more than the rest, asked otherwise, and kept for next time", async () => {
  const kept = new Map(), memory = { recall: (k) => kept.get(k) ?? null, keep: (k, v) => kept.set(k, whole(v)), note: () => {} };
  let asked = 0; const getJson = async (u) => { asked++; if (u.includes("list=search")) return { query: { search: people.map((c) => ({ title: c.id })) } };
    if (u.includes("props=labels|descriptions")) return { entities: Object.fromEntries(people.map((c) => [c.id, { id: c.id, labels: { en: { value: c.label } }, descriptions: { en: { value: c.description } }, claims: {}, sitelinks: { enwiki: { title: c.label } } }])) };
    return { query: { pages: Object.fromEntries(people.map((c, i) => [i, { title: c.label, extract: c.intro }])) } }; };
  const go = (found) => nameReply("who is king leopold?", { rowsOf: () => rows, split: (t) => [t], memory, getJson, find: async () => found });
  const r = await go([p("King Leopold in the Congo"), p("the Congo of King Leopold")]);
  assert.match(r.text, /^Most likely Leopold II/); assert.match(r.text, /could also be Leopold I /);
  const before = asked, again = await go([]); assert.equal(asked, before, "kept: nothing asked again"); assert.match(again.text, /^Most likely/);
  kept.clear(); assert.match((await go([p("King Leopold of the Belgians")])).text, /When you say “King Leopold”, do you mean/);
});
