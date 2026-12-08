// english-words.test.mjs — a word the dictionary lists, as typed or by its lemma, is English; another language's words are not.
import { test } from "node:test";
import assert from "node:assert/strict";
import { englishWord } from "./english-words.mjs";

const listed = new Set(["lent", "borrow", "stapler"]);
test("listed as typed or by lemma", () => {
  assert.ok(englishWord({ form: "Stapler" }, listed));
  assert.ok(englishWord({ form: "borrowed", lemma: "borrow" }, listed));
  assert.ok(!englishWord({ form: "milte", lemma: "milte" }, listed));
  assert.ok(!englishWord({}, listed));
});
