import test from "node:test";
import assert from "node:assert/strict";
import { fileReply, asksOfThis, asksDeeds } from "./file-ask.mjs";

const w = (id, form, upos, deprel, head, lemma = form.toLowerCase()) => ({ id, form, upos, deprel, head, lemma });
const parse = [
  { order: 0, text: "Riley followed the conductor.", rows: [w(1, "Riley", "PROPN", "nsubj", 2), w(2, "followed", "VERB", "root", 0, "follow"), w(3, "the", "DET", "det", 4), w(4, "conductor", "NOUN", "obj", 2)] },
  { order: 1, text: "He said nothing.", rows: [w(1, "He", "PRON", "nsubj", 2), w(2, "said", "VERB", "root", 0, "say"), w(3, "nothing", "PRON", "obj", 2)] },
  { order: 2, text: "The road led to York.", rows: [w(1, "The", "DET", "det", 2), w(2, "road", "NOUN", "nsubj", 3), w(3, "led", "VERB", "root", 0, "lead"), w(4, "to", "ADP", "case", 5), w(5, "York", "PROPN", "obl", 3)] },
];
const cast = { mentionOf: { "0.1": "r", "0.4": "c", "1.1": "r", "2.2": "road", "2.5": "y" } }, label = (x) => ({ r: "Riley", c: "conductor", road: "road", y: "York" })[x];
const Q = (s) => ({
  "what is this about?": [w(1, "what", "PRON", "root", 0), w(2, "is", "AUX", "cop", 1, "be"), w(3, "this", "PRON", "nsubj", 1), w(4, "about", "ADP", "case", 1)],
  "what did Riley do?": [w(1, "what", "PRON", "obj", 4), w(2, "did", "AUX", "aux", 4, "do"), w(3, "Riley", "PROPN", "nsubj", 4), w(4, "do", "VERB", "root", 0)],
  "what did York do?": [w(1, "what", "PRON", "obj", 4), w(2, "did", "AUX", "aux", 4, "do"), w(3, "York", "PROPN", "nsubj", 4), w(4, "do", "VERB", "root", 0)],
  "what did Napoleon do?": [w(1, "what", "PRON", "obj", 4), w(2, "did", "AUX", "aux", 4, "do"), w(3, "Napoleon", "PROPN", "nsubj", 4), w(4, "do", "VERB", "root", 0)],
  "how do you know this?": [w(1, "how", "ADV", "advmod", 4), w(2, "do", "AUX", "aux", 4), w(3, "you", "PRON", "nsubj", 4), w(4, "know", "VERB", "root", 0), w(5, "this", "PRON", "obj", 4)],
})[s] ?? [];
const ask = (s) => fileReply(s, { file: { from: 0, to: 3 }, parse, cast, label, rowsOf: Q });

test("“this” is the file: who it is mostly about, with a sentence of it", () => {
  const r = ask("what is this about?");
  assert.match(r.text, /^It's mostly about Riley/); assert.match(r.text, /“Riley followed the conductor\.”/);
});
test("what someone did is the sentences where that referent does something, a bound “he” included", () => {
  assert.match(ask("what did Riley do?").text, /Riley followed.*He said nothing/);
});
test("a name that does nothing in the file is said to do nothing there; a name the file lacks is left to the rest of the chat", () => {
  assert.match(ask("what did York do?").text, /names York, but/);
  assert.equal(ask("what did Napoleon do?"), null);
  assert.equal(ask("how do you know this?"), null);
  assert.equal(asksOfThis(Q("how do you know this?")), false);
  assert.equal(asksDeeds(Q("what is this about?")), null);
});
