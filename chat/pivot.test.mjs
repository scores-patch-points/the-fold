// pivot.test.mjs — a rendering is used only if the numbers and a name came through. Omnilingual (the owner, 2026-12-08).
import { test } from "node:test";
import assert from "node:assert/strict";
import { checkPivot, wikiCode } from "./pivot.mjs";

const propn = (form) => ({ form, upos: "PROPN" }), num = (form) => ({ form, upos: "NUM" });
test("numbers must be neither lost nor invented", () => {
  assert.equal(checkPivot("Combien font 17 fois 24 ?", "How much is 17 times 24?"), null);
  assert.equal(checkPivot("Combien font 17 fois 24 ?", "How much is 17 times 2?"), "a number was lost");
  assert.equal(checkPivot("Quanto è il doppio?", "How much is double 40?"), "a number appeared");
  assert.equal(checkPivot("Tengo tres gatos", "I have 3 cats", [num("tres")]), null);
});
test("a name may be translated, but one must remain", () => {
  assert.equal(checkPivot("¿Cuál es la capital de España?", "What is the capital of Spain?", [propn("España")]), null);
  assert.equal(checkPivot("Marie est partie.", "she left.", [propn("Marie")]), "no name survived");
});
test("each language's own encyclopedia", () => {
  for (const [stem, code] of [["fra", "fr"], ["spa", "es"], ["arb", "ar"], ["jpn", "ja"], ["cmn-hans", "zh"]]) assert.equal(wikiCode(stem), code);
});
