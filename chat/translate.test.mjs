// translate.test.mjs — a translation with an English word left inside is refused; a good one, a shared word and a carried name are not. The strings are ones
// the small model gave (2026-12-08) or like them. Needs the priors; skips without them.
import { test } from "node:test";
import assert from "node:assert/strict";
import { leftInEnglish } from "./translate.mjs";

const can = (await leftInEnglish("He noted that.", "I've noted that.", "spa")) !== null;
const T = { skip: can ? false : "no Spanish and English priors here" };

test("a word left in English, whole or glued inside another", T, async () => {
  assert.equal(await leftInEnglish("He noted eso.", "I've noted that.", "spa"), "noted");
  assert.equal(await leftInEnglish("Ik heb dat noted.", "I've noted that.", "nld"), "noted");
  assert.equal(await leftInEnglish("Ich habe esNoted.", "I've noted that.", "deu"), "esnoted");
});
test("a translation, a word both languages have, and a name carried over", T, async () => {
  for (const [answer, english, to] of [["Lo recordaré.", "I will remember that.", "spa"], ["Je comprends.", "I understand.", "fra"], ["Das Hotel ist gut.", "The hotel is good.", "deu"], ["El gato está en casa de Ingrid.", "The cat is at Ingrid's house.", "spa"]])
    assert.equal(await leftInEnglish(answer, english, to), null, answer);
});
