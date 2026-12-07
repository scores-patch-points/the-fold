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

test("what was only said as possible gets neither yes nor no, and is quoted as not settled", () => {
  const maybe = { ...c("Marco might have signed the lease.", "sign", "marco"), asserted: false };
  const a = answerYesNo(c("q", "sign", "marco"), [maybe]);
  assert.equal(a.said, "not settled"); assert.doesNotMatch(a.text, /^(Yes|No)\b/); assert.match(a.text, /Marco might have signed the lease\./);
});

test("a stated claim still answers when a later one only wonders", () => {
  const stated = { ...c("Marco signed the lease.", "sign", "marco"), asserted: true }, maybe = { ...c("Marco might not have signed the lease.", "sign", "marco", true), asserted: false };
  assert.equal(answerYesNo(c("q", "sign", "marco"), [stated, maybe]).said, "yes");
});
