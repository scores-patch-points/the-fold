// ground.test.mjs — what was told is not looked up; a new name or an untold thing still may be.
import { test } from "node:test";
import assert from "node:assert/strict";
import { groundOf, groundGap } from "./ground.mjs";

const w = (id, form, upos, head = 0, deprel = "dep", lemma = form) => ({ id, form, lemma, upos, head, deprel });
const parse = [{ order: 0, text: "The farmer sold a zebrafish.", rows: [w(2, "farmer", "NOUN"), w(5, "zebrafish", "NOUN")] }];
const where = (noun, det = "the") => [w(1, "where", "ADV", 4), w(2, det, "DET", 3), w(3, noun, "NOUN", 4, "nsubj"), w(4, "from", "ADP")];

test("told things stay home; new figures may be fetched", () => {
  const g = groundOf(where("farmer"), parse); assert.deepEqual(g.about, ["farmer"]); assert.match(groundGap(g), /about the farmer.*sold a zebrafish/);
  assert.equal(groundOf(where("president"), parse), null, "never told");
  assert.equal(groundOf(where("farmer", "a"), parse), null, "a farmer, not the one told");
  assert.equal(groundOf([...where("farmer"), w(5, "Leopold", "PROPN", 4)], parse), null, "a new name");
  assert.equal(groundOf(where("farmer"), [], {}), null);
  assert.equal(groundOf(where("farmer"), parse, { given: () => true }), null, "only a source said it");
  assert.ok(groundOf([w(1, "where", "ADV", 3), w(2, "he", "PRON", 3, "nsubj"), w(3, "live", "VERB")], parse));
});

import { onlyAsOwner } from "./ground.mjs";
test("a name told only as an owner is not the one asked about", () => {
  const told = [{ order: 0, text: "Anna's brother signed.", rows: [w(1, "Anna", "PROPN", 3, "nmod:poss"), w(3, "brother", "NOUN", 4, "nsubj")] }];
  assert.equal(onlyAsOwner([w(2, "Anna", "PROPN", 3, "nsubj")], told).name, "Anna");
  assert.equal(onlyAsOwner([w(2, "Anna", "PROPN", 3, "nmod:poss")], told), null, "asked as owner");
  assert.equal(onlyAsOwner([w(2, "Ben", "PROPN", 3, "nsubj")], told), null);
});
