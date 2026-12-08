// The claim and the holograph tree must name the same participants, each with the words it was said in. Uses janus's own clause cutter; skips where JANUS_HOME is not set.
import { test } from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { claims } from "./eot-claims.mjs";
import { karakaRows } from "../../Zenodotus/native/adapters/text/karaka-total.mjs";

const clausesOf = process.env.JANUS_HOME && process.env.PHAROS_LIB && process.env.FOLD_SUPPORT_AUX
  ? (await import(pathToFileURL(path.join(process.env.JANUS_HOME, "native", "organs", "clauses.mjs")).href)).clausesOf : null;
const skip = clausesOf ? false : "set JANUS_HOME, PHAROS_LIB and FOLD_SUPPORT_AUX";
const who = { at: () => null, byHead: () => null, byPronoun: () => null, head: () => null };
// [form, lemma, upos, head, deprel, feats]
const read = (text, spec) => {
  const rows = karakaRows(spec.map(([form, lemma, upos, head, deprel, feats = "_"], i) => ({ id: i + 1, form, lemma, upos, head, deprel, feats })), { stem: "eng" });
  return claims(clausesOf, who, { rows, text });
};
const of = (cs, pred) => cs.find((c) => c.pred === pred);
const took = (text, c, role) => c.participants.filter((p) => p.role === role).map((p) => [p.says, p.at ? text.slice(...p.at) : null]);
const V = "VerbForm=Fin|Mood=Ind|Tense=Past";

test("a relative word gives way to the thing its clause hangs on", { skip }, () => {
  const s = "The horse that the farmer sold ran.";
  const c = of(read(s, [["The", "the", "DET", 2, "det"], ["horse", "horse", "NOUN", 7, "nsubj"], ["that", "that", "PRON", 6, "obj", "PronType=Rel"], ["the", "the", "DET", 5, "det"], ["farmer", "farmer", "NOUN", 6, "nsubj"], ["sold", "sell", "VERB", 2, "acl:relcl", V], ["ran", "run", "VERB", 0, "root", V], [".", ".", "PUNCT", 7, "punct"]]), "sell");
  assert.deepEqual(took(s, c, "karman"), [["horse", "The horse"]]);
  assert.deepEqual(took(s, c, "kartṛ"), [["farmer", "the farmer"]]);
  assert.equal(c.says.karman, "horse");
});

test("an open complement is done by the one the main verb names", { skip }, () => {
  const tried = "Tom tried to paint the fence.";
  const a = of(read(tried, [["Tom", "Tom", "PROPN", 2, "nsubj"], ["tried", "try", "VERB", 0, "root", V], ["to", "to", "PART", 4, "mark"], ["paint", "paint", "VERB", 2, "xcomp", "VerbForm=Inf"], ["the", "the", "DET", 6, "det"], ["fence", "fence", "NOUN", 4, "obj"], [".", ".", "PUNCT", 2, "punct"]]), "paint");
  assert.deepEqual(took(tried, a, "kartṛ"), [["Tom", "Tom"]]);
  assert.equal(a.says["kartṛ"], "Tom");
  const asked = "Anna asked Ben to leave.";
  const b = of(read(asked, [["Anna", "Anna", "PROPN", 2, "nsubj"], ["asked", "ask", "VERB", 0, "root", V], ["Ben", "Ben", "PROPN", 2, "obj"], ["to", "to", "PART", 5, "mark"], ["leave", "leave", "VERB", 2, "xcomp", "VerbForm=Inf"], [".", ".", "PUNCT", 2, "punct"]]), "leave");
  assert.deepEqual(took(asked, b, "kartṛ"), [["Ben", "Ben"]]);
});

test("each participant of one role is kept with its own words", { skip }, () => {
  const pair = "Dana and Omar signed.";
  const a = of(read(pair, [["Dana", "Dana", "PROPN", 4, "nsubj"], ["and", "and", "CCONJ", 3, "cc"], ["Omar", "Omar", "PROPN", 1, "conj"], ["signed", "sign", "VERB", 0, "root", V], [".", ".", "PUNCT", 4, "punct"]]), "sign");
  assert.deepEqual(took(pair, a, "kartṛ"), [["Dana", "Dana"], ["Omar", "Omar"]]);
  const met = "She met him in Paris in a cafe.";
  const b = of(read(met, [["She", "she", "PRON", 2, "nsubj"], ["met", "meet", "VERB", 0, "root", V], ["him", "he", "PRON", 2, "obj"], ["in", "in", "ADP", 5, "case"], ["Paris", "Paris", "PROPN", 2, "obl"], ["in", "in", "ADP", 8, "case"], ["a", "a", "DET", 8, "det"], ["cafe", "cafe", "NOUN", 2, "obl"], [".", ".", "PUNCT", 2, "punct"]]), "meet");
  assert.deepEqual(took(met, b, "adhikaraṇa"), [["Paris", "in Paris"], ["cafe", "in a cafe"]]);
});

test("a plain clause reads as before, nothing doubled", { skip }, () => {
  const s = "The farmer sold the horse.";
  const c = of(read(s, [["The", "the", "DET", 2, "det"], ["farmer", "farmer", "NOUN", 3, "nsubj"], ["sold", "sell", "VERB", 0, "root", V], ["the", "the", "DET", 5, "det"], ["horse", "horse", "NOUN", 3, "obj"], [".", ".", "PUNCT", 3, "punct"]]), "sell");
  assert.equal(c.participants.filter((p) => ["kartṛ", "karman"].includes(p.role)).length, 2);
  assert.deepEqual(took(s, c, "karman"), [["horse", "the horse"]]);
});

test("words that cannot be found again are a gap, not a guess", { skip }, () => {
  const c = of(read("Something else entirely.", [["Dana", "Dana", "PROPN", 2, "nsubj"], ["signed", "sign", "VERB", 0, "root", V]]), "sign");
  assert.equal(c.participants.find((p) => p.role === "kartṛ").at, null);
});
