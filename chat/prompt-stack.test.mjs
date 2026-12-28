// prompt-stack.test.mjs — the escalation spine: local by default, the frontier only on a frontier message with the remote available, and it stays there when named.
import { test } from "node:test";
import assert from "node:assert/strict";
import { escalateTo, minimalBrief, anonymizeBrief, deAnonymize, chooseModel } from "./prompt-stack.mjs";

const r = (form, lemma, upos) => ({ form, lemma: lemma ?? form, upos, feats: "" });
const askedRows = [r("When", "when", "ADV"), r("did", "do", "AUX"), r("Mona", "Mona", "PROPN"), r("paint", "paint", "VERB"), r("?", "?", "PUNCT")];
const writeRows = [r("Write", "write", "VERB"), r("a", "a", "DET"), r("poem", "poem", "NOUN")];

test("a question the local layer settles stays local, and the remote is never asked about availability", async () => {
  const rows = askedRows;
  assert.equal(escalateTo("When did Mona paint it?", rows).layer, "local");
  const picked = chooseModel({ message: "When did Mona paint it?", rows, current: "gemma2:2b", remote: "remote:front", remoteAvailable: true });
  assert.equal(picked.model, "gemma2:2b");
  assert.equal(picked.layer, "local");
});

test("a frontier message goes to the remote only when it is available", () => {
  assert.equal(escalateTo("Write a poem", writeRows).layer, "frontier");
  assert.equal(chooseModel({ message: "Write a poem", rows: writeRows, current: "gemma2:2b", remote: "remote:front", remoteAvailable: true }).model, "remote:front");
  assert.equal(chooseModel({ message: "Write a poem", rows: writeRows, current: "gemma2:2b", remote: "remote:front", remoteAvailable: false }).model, "gemma2:2b");
  const named = chooseModel({ message: "Write a poem", rows: writeRows, current: "remote:front", remote: "remote:front", remoteAvailable: false });
  assert.deepEqual([named.model, named.layer], ["remote:front", "frontier"]);
});

test("the minimal brief carries only the told sentences that share a name, and anonymize restores by its key", () => {
  const rowsOf = (t) => String(t ?? "").replaceAll(".", "").replaceAll(",", "").replaceAll("?", "").split(" ").filter(Boolean).map((w) => r(w, w.toLowerCase(), w[0] === w[0].toUpperCase() ? "PROPN" : "NOUN"));
  const told = [{ text: "Mona painted Guernica." }, { text: "The river flooded the town." }];
  const brief = minimalBrief("Who did Mona paint it for?", told, { rowsOf });
  assert.deepEqual(brief.told.map((x) => x.text), ["Mona painted Guernica."]);
  const { brief: masked, key } = anonymizeBrief(["Mona painted Guernica for Ana."], { rowsOf, names: ["Ana"] });
  assert.equal(masked[0].includes("Mona") || masked[0].includes("Ana"), false);
  assert.equal(deAnonymize(masked[0], key), "Mona painted Guernica for Ana.");
});
