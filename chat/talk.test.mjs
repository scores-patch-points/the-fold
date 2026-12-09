// talk.test.mjs — which messages call for the model's talk, and what of its talk may be shown. Rows are written out here as the reader gives them;
// talk-reader.test.mjs runs the same through the real reader.
import { test } from "node:test";
import assert from "node:assert/strict";
import { pieces, markOf, route, shapeOf } from "./talk.mjs";

test("a reply of the model's own is marked, and a draft says to check it", () => {
  assert.match(markOf("advice", "gemma2:2b"), /gemma2:2b's own words, not checked/);
  assert.match(markOf("make", "gemma2:2b"), /draft .*Check the details/);
});
test("markup is stripped and bullets kept", () => {
  const p = pieces("**Try this:**\n* Soak the rice.\n\n- Fry it.", (x) => [x]);
  assert.deepEqual(p.map((x) => (x.parts.length ? `${x.bullet}${x.parts.join(" ")}` : "")), ["Try this:", "• Soak the rice.", "", "• Fry it."]);
});
test("what was computed or recalled stands, whatever the message looks like", async () => {
  for (const type of ["calculation", "time", "recall", "correction"]) assert.equal(await route({ message: "x", rows: [{ id: 1, head: 0, form: "go", lemma: "go", upos: "VERB", feats: "Mood=Imp" }], reply: { type, handled: true }, thought: async () => "advice" }), null);
});
test("a question about what was told is never handed to the model's guess", async () => {
  let asked = 0;
  const rows = [{ id: 1, head: 0, form: "where", lemma: "where", upos: "ADV" }, { id: 2, head: 1, form: "?", upos: "PUNCT" }];
  assert.equal(await route({ message: "where?", rows, reply: { type: "identity", handled: false }, aboutTold: true, spokeLast: true, thought: async () => { asked++; return "small_talk"; } }), null);
  assert.equal(asked, 0);
});
test("a farewell nobody does anything in is talk, not a fact to file", async () => {
  const rows = [{ id: 1, head: 0, form: "cheerio", upos: "INTJ" }];
  assert.deepEqual(await route({ message: "cheerio", rows, reply: { type: "read", handled: true }, thought: async () => null }), { talk: "social" });
});
test("what you yourself did is never the model's to answer", async () => {
  const rows = [{ id: 1, head: 3, form: "where", upos: "ADV", deprel: "advmod" }, { id: 2, head: 3, form: "I", upos: "PRON", deprel: "nsubj", feats: "Person=1|Number=Sing" }, { id: 3, head: 0, form: "park", upos: "VERB", deprel: "root", feats: "Tense=Past" }, { id: 4, head: 3, form: "?", upos: "PUNCT" }];
  assert.equal(await route({ message: "where did I park?", rows, reply: { type: "relational", handled: false }, thought: async () => "small_talk" }), null);
});

// rows as a Spanish codec writes them: "¿Cómo fue tu día?" — the question word and the possessive of the one spoken to are marks, in any language
test("asked about something of yours, in another language, by the same marks", () => {
  const rows = [{ id: 1, head: 2, form: "¿", upos: "PUNCT" }, { id: 2, head: 0, form: "Cómo", lemma: "cómo", upos: "ADV", deprel: "root", feats: "PronType=Int,Rel" }, { id: 3, head: 2, form: "fue", lemma: "ser", upos: "AUX", deprel: "cop", feats: "Tense=Past" },
    { id: 4, head: 5, form: "tu", lemma: "tu", upos: "DET", deprel: "det", feats: "Number=Sing|Person=2|Poss=Yes|PronType=Prs" }, { id: 5, head: 2, form: "día", lemma: "día", upos: "NOUN", deprel: "nsubj" }, { id: 6, head: 2, form: "?", upos: "PUNCT" }];
  assert.equal(shapeOf(rows), "about-me");
});

