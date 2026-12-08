// privacy.test.mjs — local mode sends nothing; a switched-off or undeclared source is refused; a redirect is asked again; a phrase counts only where the page holds it.
import { test } from "node:test";
import assert from "node:assert/strict";
import { decide, install } from "./net-gate.mjs";
import { exactAt, phraseExamples, archiveExamples } from "./phrase-source.mjs";
import { frameOf, phraseMeaning } from "./phrase-meaning.mjs";

test("the door: local mode, switches, undeclared hosts, this computer", () => {
  const net = { mode: "internet", off: ["wikipedia"] };
  assert.equal(decide({ mode: "local" }, "https://www.wikidata.org/w/api.php").ok, false);
  assert.equal(decide({ mode: "local" }, "http://127.0.0.1:11434/api/chat").ok, true);
  assert.equal(decide(net, "https://www.loc.gov/x").ok, true);
  assert.equal(decide(net, "https://en.wikipedia.org/w/api.php").ok, false);
  assert.equal(decide(net, "https://example.com/").ok, false);
  assert.equal(decide(net, "https://evilwikidata.org/").ok, false);
  assert.equal(decide(net, "http://localhost.example.com/").ok, false);
});

test("wrapped fetch: nothing leaves in local mode, and a redirect to an undeclared host is not followed", async () => {
  const sent = []; let setting = { mode: "local" }; const seen = [];
  globalThis.fetch = async (u) => { sent.push(String(u)); return new Response(null, { status: 302, headers: { location: "https://example.com/else" } }); };
  install({ setting: () => setting, asked: (r) => seen.push(r) });
  await assert.rejects(fetch("https://www.loc.gov/a"), /local only/); assert.equal(sent.length, 0);
  setting = { mode: "internet", off: [] };
  await assert.rejects(fetch("https://www.loc.gov/a"), /not a declared source/); assert.deepEqual(sent, ["https://www.loc.gov/a"]);
  assert.deepEqual(seen.map((r) => r.sent), [false, true, false]);
});

test("a phrase counts only where the page's own text holds it", async () => {
  assert.ok(exactAt("He asked, \"What’s  the deal?\" at once", "what's the deal"));
  assert.equal(exactAt("what's the dealer doing", "what's the deal"), null);
  const pages = { a: "we deal in groceries", b: "What's the deal? he asked." };
  const getJson = async (u) => (u.includes("collections") ? { pagination: { of: 870 }, results: ["a", "b"].map((s) => ({ date: "1953", id: s, word_coordinates_url: `https://tile.loc.gov/x?segment=${s}` })) } : { p: { full_text: pages[new URL(u).searchParams.get("segment")] } });
  const r = await phraseExamples("what's the deal", { getJson, pause: async () => {} });
  assert.equal(r.looked, 2); assert.deepEqual(r.examples.map((x) => x.url), ["b"]);
});

test("asked plainly: a phrase the dictionary has is read as the phrase, with what was told; anything else is left alone", async () => {
  const w = (id, form, lemma, upos, deprel = "dep") => ({ id, form, lemma, upos, deprel });
  const q = [w(1, "What", "what", "PRON"), w(2, "was", "be", "AUX"), w(3, "his", "he", "PRON", "nmod:poss"), w(4, "deal", "deal", "NOUN"), w(5, "with", "with", "ADP"), w(6, "the", "the", "DET"), w(7, "horses", "horse", "NOUN")];
  assert.equal(frameOf(q).phrase, "what's the deal");
  const parse = [{ order: 0, text: "The farmer sold a horse.", rows: [w(1, "farmer", "farmer", "NOUN"), w(2, "horse", "horse", "NOUN")] }, { order: 1, text: "He regretted it.", rows: [w(1, "He", "he", "PRON")] }, { order: 2, text: "Rain fell.", rows: [w(1, "Rain", "rain", "NOUN")] }];
  const cast = { mentionOf: { "0.1": "a", "0.2": "b", "1.1": "a" } };
  const sent = [], getJson = async (u) => { sent.push(u); return u.includes("deal") ? { en: [{ definitions: [{ definition: "<i>Why</i> did something happen?" }] }] } : null; };
  const un = { handled: false, text: "no" }, r = await phraseMeaning(un, "q?", { parse, cast, rowsOf: () => q, getJson });
  assert.match(r.text, /He regretted it/); assert.doesNotMatch(r.text, /Rain/); assert.match(r.text, /Why did something happen/);
  assert.equal(sent.length, 1); assert.ok(!sent[0].includes("horse"), "only the phrase is sent");
  const capital = [w(1, "What", "what", "PRON"), w(2, "is", "be", "AUX"), w(3, "the", "the", "DET"), w(4, "capital", "capital", "NOUN")];
  assert.equal(await phraseMeaning(un, "q?", { parse, cast, rowsOf: () => capital, getJson }), un);
  const answered = { handled: true, text: "yes" }; assert.equal(await phraseMeaning(answered, "q?", { parse, cast, rowsOf: () => q, getJson }), answered);
});

test("the Archive: one per title, only where its shown text holds the phrase", async () => {
  const hit = (identifier, meta_title, text) => ({ fields: { identifier, meta_title, meta_year: [2005] }, highlight: { text: [text] } });
  const r = await archiveExamples("what's the deal", { getJson: async () => ({ hits: { hits: [hit("a", "A", "So {{{What\u2019s  the  deal}}}? he said"), hit("a2", "A", "{{{what's the deal}}}"), hit("b", "B", "{{{what is}}} the deal")] } }) });
  assert.deepEqual(r.map((x) => x.url), ["https://archive.org/details/a"]);
});
