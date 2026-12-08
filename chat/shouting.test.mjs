// a message with no small letter in it is read as text typed without capitals (adapters/text/recase.mjs)
import test from "node:test"; import assert from "node:assert/strict";
import { recaseEnglish } from "../../Zenodotus/native/adapters/text/recase.mjs";
test("all capitals carry no capitals; mixed case and a lone letter are respected; no character moves", () => {
  const r = recaseEnglish("HAHAH");
  assert.equal(r.text, "hahah"); assert.equal(r.changes[0].typed, "HAHAH");
  assert.equal(recaseEnglish("I").text, "I");
  assert.equal(recaseEnglish("Pierre loves NASA").text, "Pierre loves NASA");
  assert.equal(recaseEnglish("ITS TOO MUCH").text.length, "ITS TOO MUCH".length);
});
