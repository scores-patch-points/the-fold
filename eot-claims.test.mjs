// eot-claims.test.mjs — roles hold addresses of beings: the same being matches however it was said, two beings of different heads never do.
import { test } from "node:test";
import assert from "node:assert/strict";
import { beings } from "./eot-claims.mjs";

test("an address is of the first mention and survives the thread being folded again under other ids", () => {
  const w = (id, lemma, upos) => ({ id, lemma, upos });
  const parse = [{ order: 0, text: "The farmer sold a horse.", rows: [w(2, "farmer", "NOUN"), w(5, "horse", "NOUN")] }, { order: 1, text: "He regretted it.", rows: [w(1, "he", "PRON"), w(3, "it", "PRON")] }];
  const a = beings(parse, { mentionOf: { "0.2": "n1", "0.5": "n2", "1.1": "n1", "1.3": "n2" }, edges: [] }), b = beings(parse, { mentionOf: { "0.2": "x7", "0.5": "x9", "1.1": "x7", "1.3": "x9" }, edges: [] });
  assert.equal(a.at(1, 1), a.at(0, 2)); assert.notEqual(a.at(0, 2), a.at(0, 5)); assert.equal(a.at(0, 2), b.at(1, 1));
  assert.equal(a.byHead("horse"), a.at(0, 5)); assert.equal(a.byPronoun("he"), a.at(0, 2)); assert.equal(a.head(a.at(1, 3)), "horse");
  const two = beings([{ order: 0, text: "He and he.", rows: [w(1, "he", "PRON"), w(3, "he", "PRON")] }], { mentionOf: { "0.1": "a", "0.3": "b" }, edges: [] });
  assert.equal(two.byPronoun("he"), null, "two it could be: none is chosen");
});

test("whose tells beings apart: two owners are two beings, and a mention with no owner is given to neither", () => {
  const w = (id, lemma, upos, head = 0, deprel = "dep") => ({ id, lemma, upos, head, deprel });
  const row = (owner) => [w(1, owner, "PROPN", 3, "nmod:poss"), w(3, "brother", "NOUN")];
  const parse = [{ order: 0, text: "Anna's brother.", rows: row("Anna") }, { order: 1, text: "Ben's brother.", rows: row("Ben") }, { order: 2, text: "The brother.", rows: [w(2, "brother", "NOUN")] }];
  const who = beings(parse, { mentionOf: { "0.3": "b", "1.3": "b", "2.2": "b" }, edges: [] });
  assert.notEqual(who.at(0, 3), who.at(1, 3)); assert.equal(who.at(2, 2), null);
  assert.equal(who.byHead("brother", "ben"), who.at(1, 3)); assert.equal(who.byHead("brother"), null); assert.equal(who.byHead("brother", "carl"), null);
});
