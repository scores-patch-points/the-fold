// What a clause said about its own certainty and its participants reaches the claim: its gaps, every participant of a role, and a role the reader holds as contested.
import { test } from "node:test";
import assert from "node:assert/strict";
import { claims } from "./eot-claims.mjs";
import { answerYesNo } from "./yesno.mjs";

const who = { at: () => null, byHead: () => null, byPronoun: () => null, head: () => null };
const row = (id, lemma, upos, head, deprel, panini = null, extra = {}) => ({ id, form: lemma, lemma, upos, head, deprel, feats: "_", ...(panini ? { panini } : {}), ...extra });
const one = (gaps = []) => (meaning) => [{ meaning, polarity: "affirm", asserted: true, relation: "root", gaps }];
const read = (rows, gaps) => claims(one(gaps), who, { rows, text: rows.map((r) => r.form).join(" ") })[0];

test("the clause's gaps are returned with the claim", () => {
  const c = read([row(1, "leave", "VERB", 0, "root")], [{ gap: "shared_subject_unread" }]);
  assert.deepEqual(c.gaps, [{ gap: "shared_subject_unread" }]);
});

test("two participants in one role are both kept", () => {
  const c = read([row(1, "meet", "VERB", 0, "root"), row(2, "monday", "NOUN", 1, "obl", "adhikaraṇa"), row(3, "paris", "PROPN", 1, "obl", "adhikaraṇa")]);
  assert.deepEqual(c.participants.filter((p) => p.role === "adhikaraṇa").map((p) => p.says), ["monday", "paris"]);
});

test("a contested role says so", () => {
  const c = read([row(1, "see", "VERB", 0, "root"), row(2, "dana", "PROPN", 1, "nsubj", "kartṛ", { karakaContested: ["karman"] })]);
  assert.deepEqual(c.participants[0].contested, ["karman"]);
});

const both = () => read([row(1, "sign", "VERB", 0, "root"), row(2, "dana", "PROPN", 1, "nsubj", "kartṛ"), row(3, "and", "CCONJ", 4, "cc"), row(4, "omar", "PROPN", 2, "conj")]);

test("the second member of a coordinated doer is a doer", () => {
  assert.deepEqual(both().participants.filter((p) => p.role === "kartṛ").map((p) => p.says), ["dana", "omar"]);
});

test("a yes-or-no question about the second doer is answered yes", () => {
  const told = both(), omar = told.participants?.find((p) => p.says === "omar")?.ref ?? "omar";
  assert.equal(answerYesNo({ pred: "sign", deny: false, roles: { "kartṛ": omar } }, [told])?.said, "yes");
});
