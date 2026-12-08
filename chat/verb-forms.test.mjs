// verb-forms.test.mjs — a past form is put under its own verb, from the list; everything else is left as read.
import { test } from "node:test";
import assert from "node:assert/strict";
import { byForm } from "./verb-forms.mjs";

const listed = new Map([["lent", ["lend"]], ["left", ["leave"]], ["slept", ["sleep"]]]);
const past = (form, lemma) => ({ form, lemma, upos: "VERB", feats: "Tense=Past|VerbForm=Fin" });
test("filed under another verb: put right", () => { assert.equal(byForm(past("lent", "loan"), listed).lemma, "lend"); });
test("already right, not past, not a verb, or not listed: left as read", () => {
  assert.equal(byForm(past("left", "leave"), listed).lemma, "leave");
  assert.equal(byForm({ form: "lent", lemma: "lent", upos: "NOUN" }, listed).lemma, "lent");
  assert.equal(byForm({ form: "left", lemma: "left", upos: "VERB", feats: "Tense=Pres" }, listed).lemma, "left");
  assert.equal(byForm(past("walked", "walk"), listed).lemma, "walk");
});
