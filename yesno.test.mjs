// yesno.test.mjs — yes, no, or not told, from the same event done by the same being.
import { test } from "node:test";
import assert from "node:assert/strict";
import { answerYesNo, isYesNo } from "./yesno.mjs";
const c = (sentence, pred, who, deny = false) => ({ sentence, pred, roles: { "kartṛ": who }, deny });
const told = [c("Anna's brother signed the budget.", "sign", "b|anna"), c("Ben's brother did not sign it.", "sign", "b|ben", true)];
test("plain and sourced", () => {
  assert.match(answerYesNo(c("q", "sign", "b|ben"), told).text, /^No\. You told me: “Ben's brother did not sign it\.”$/);
  assert.match(answerYesNo(c("q", "sign", "b|anna"), told).text, /^Yes\./);
  assert.match(answerYesNo(c("q", "sign", "anna"), told).text, /^You haven't told me that\. .*someone else/);
  assert.equal(answerYesNo(c("q", "paint", "anna"), told), null);
  assert.ok(isYesNo([{ upos: "AUX", lemma: "do" }], "did he?")); assert.ok(!isYesNo([{ upos: "PRON", lemma: "who" }], "who did?"));
});
