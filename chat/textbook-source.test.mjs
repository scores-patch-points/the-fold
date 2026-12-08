import test from "node:test";
import assert from "node:assert/strict";
import { textbookAsk, textbooksFor, textbookReply } from "./textbook-source.mjs";

const w = (id, form, upos, lemma = form.toLowerCase()) => ({ id, form, upos, lemma });
const Q = { "is there an open textbook on grammar?": [w(1, "is", "AUX", "be"), w(2, "there", "PRON"), w(3, "an", "DET"), w(4, "open", "ADJ"), w(5, "textbook", "NOUN"), w(6, "on", "ADP"), w(7, "grammar", "NOUN"), w(8, "?", "PUNCT")],
  "find me a free textbook about organic chemistry": [w(1, "find", "VERB"), w(2, "me", "PRON"), w(3, "a", "DET"), w(4, "free", "ADJ"), w(5, "textbook", "NOUN"), w(6, "about", "ADP"), w(7, "organic", "ADJ"), w(8, "chemistry", "NOUN")],
  "what is a textbook?": [w(1, "what", "PRON"), w(2, "is", "AUX", "be"), w(3, "a", "DET"), w(4, "textbook", "NOUN"), w(5, "?", "PUNCT")],
  "who wrote the book on grammar?": [w(1, "who", "PRON"), w(2, "wrote", "VERB", "write"), w(3, "the", "DET"), w(4, "book", "NOUN"), w(5, "on", "ADP"), w(6, "grammar", "NOUN")] };
const rowsOf = (s) => Q[s] ?? [];
const found = { totalCount: 29, indexItems: [
  { itemIdentifier: "a1", title_EN: "Language Landscapes", authorNames: ["Reynolds, Brett"], licence: "CC BY | https://creativecommons.org/licenses/by/4.0/", itemTypes: ["Learning Resource", "Textbook"], abstract_EN: "A guide to how English works. It has chapters." },
  { itemIdentifier: "a2", title_EN: "Writing for Success", authorNames: ["Withdrawn at the Request of the Author"], licence: "CC BY-NC-SA | https://creativecommons.org/licenses/by-nc-sa/4.0/", itemTypes: ["Textbook"], abstract_EN: "x" },
  { itemIdentifier: "a3", title_EN: "Effective Editing", authorNames: ["Kwantlen"], licence: "CC BY-SA | u", itemTypes: ["Workshop/Training"], abstract_EN: "y" },
  { itemIdentifier: "a4", title_EN: "Introduction to French", authorNames: ["Palacios, Rita"], licence: "CC BY-NC-SA | https://creativecommons.org/licenses/by-nc-sa/4.0/", itemTypes: ["Textbook"], abstract_EN: "French for beginners." }] };

test("the topic is what follows the textbook, not the words that name it", () => {
  assert.equal(textbookAsk(rowsOf("is there an open textbook on grammar?")), "grammar");
  assert.equal(textbookAsk(rowsOf("find me a free textbook about organic chemistry")), "organic chemistry");
  assert.equal(textbookAsk(rowsOf("what is a textbook?")), null, "a textbook with no topic is not a search");
  assert.equal(textbookAsk(rowsOf("who wrote the book on grammar?")), null, "only a textbook is asked for here");
});
test("withdrawn items and non-textbooks are left out, licences are kept, non-commercial ones are marked", async () => {
  const sent = []; const r = await textbooksFor("grammar", { getJson: async (u) => { sent.push(u); return found; } });
  assert.deepEqual(r.books.map((b) => b.title), ["Language Landscapes", "Introduction to French"]);
  assert.equal(r.books[1].noncommercial, true); assert.equal(r.books[0].noncommercial, false);
  assert.match(r.books[0].link, /item-details\/\?id=a1$/); assert.equal(r.total, 29);
  assert.equal(sent.length, 1); assert.match(sent[0], /\?k=grammar$/, "only the topic words are sent");
});
test("the reply names its source and each licence; a refusal by the privacy setting is said as such", async () => {
  const ok = await textbookReply("is there an open textbook on grammar?", { rowsOf, getJson: async () => found });
  assert.equal(ok.handled, true); assert.match(ok.text, /eCampusOntario Open Library lists 29 matches/); assert.match(ok.text, /non-commercial/); assert.equal(ok.cites[0].label, "eCampusOntario Open Library");
  const local = await textbookReply("is there an open textbook on grammar?", { rowsOf, getJson: async () => { throw new Error("local only: nothing is sent off this computer"); } });
  assert.equal(local.handled, false); assert.match(local.text, /local-only mode is on/);
  assert.equal(await textbookReply("what is a textbook?", { rowsOf, getJson: async () => { throw new Error("never"); } }), null);
});
