// The essay lane with the search and the model stood in: what it reads, what it chooses, and that nothing of the model's gets
// onto the page unchecked.
import test from "node:test";
import assert from "node:assert/strict";
import { topicOf, wordsAsked, aboutTopic, paragraphsOf, partAsked, choose, runEssay, extendEssay } from "./fold-chat-longform.js";

test("the subject is what follows about/on; a length said anywhere is not part of it", () => {
  for (const [ask, topic] of [
    // the fault: "a 1000 word essay about …" was searched whole, and the essay came out about other canals and countries
    ["write a 1000 word essay about the history of the Suez Canal", "the history of the Suez Canal"],
    // wordings the fix was not built from
    ["draft an 800-word article about Ada Lovelace.", "Ada Lovelace"],
    ["write an essay on photosynthesis in 800 words", "photosynthesis"],
    ["write about 600 words on dolphins", "dolphins"],
    ["write an essay about the Suez Canal, about 900 words", "the Suez Canal"],
    // must still work
    ["write me a long essay about the war on drugs", "the war on drugs"],
    ["write an essay on the Sermon on the Mount", "the Sermon on the Mount"],
    ["write a Suez Canal essay", "Suez Canal"],
  ]) assert.equal(topicOf(ask), topic, ask);
});

test("words asked", () => {
  assert.equal(wordsAsked("write a 1,500 word essay on x"), 1500);
  assert.equal(wordsAsked("write a long essay on x"), 1200);
  assert.equal(wordsAsked("write an essay on x"), 500);
  assert.equal(wordsAsked("write a 90000 word essay on x"), 5000);
});

test("only pages about the subject are read; another thing of the same name never joins", () => {
  const pages = ["Volga–Don Canal", "Suez Crisis", "Suez Canal", "2021 Suez Canal obstruction", "Suez Canal (film)"].map((title) => ({ title }));
  assert.deepEqual(aboutTopic("the history of the Suez Canal", pages).map((p) => p.title), ["Suez Canal", "2021 Suez Canal obstruction"]);
});

const ARTICLE = `The Alder Bridge is a stone bridge that crosses the river Wen at the town of Corby. It was opened to carts and walkers in the spring of 1822 after four years of building.

== Design ==
The engineer Martha Quill gave the bridge five arches of grey limestone from a quarry upstream. Each arch spans eleven metres and rests on a pier shaped to part the winter floods.

== Floods ==
The great flood of 1871 carried away the eastern parapet but left all five arches standing. Corby masons rebuilt the parapet the following summer using the same grey limestone.

== See also ==
Wen

== External links ==
A map of the Alder Bridge drawn by Martha Quill in the nineteenth century.`;
const stubs = (complete) => ({
  complete, findArticles: async () => [{ title: "Alder Bridge", url: "https://en.wikipedia.org/wiki/Alder_Bridge" }, { title: "Alder (tree)", url: "https://en.wikipedia.org/wiki/Alder" }],
  read: async (url) => (url.endsWith("Alder_Bridge") ? ARTICLE : assert.fail("read a page that is not about the subject")),
  searchWeb: async () => ({ pages: [], passages: [] }),
});

test("headings are the article's own, in order, and short lines are not sentences", () => {
  assert.deepEqual(paragraphsOf(ARTICLE).map((p) => [p.h, p.sentences.length]), [["Overview", 2], ["Design", 2], ["Floods", 2]]);
});

test("choosing spreads across headings and leaves out what is already said", () => {
  const facts = paragraphsOf(ARTICLE).flatMap((p) => p.sentences.map((text) => ({ text, h: p.h })));
  facts.push({ ...facts[0], h: "Floods" });
  const got = choose(facts, 1000);
  assert.equal(got.length, 6);
  assert.equal(new Set(got.map((i) => facts[i].h)).size, 3);
});

test("a model that only copies leaves an essay made of the source's own words, marked as such, and says it is short", async () => {
  const steps = [];
  const echo = async (messages) => messages[0].content.split("\n\n")[0].split("\n").join(" ");
  const r = await runEssay("write a 900 word essay about the Alder Bridge", { ...stubs(echo), onStep: (s) => steps.push(s) });
  assert.equal(r.ok, true);
  assert.deepEqual(r.doc.sections.map((s) => s.h), ["Overview", "Design", "Floods"]);
  assert.ok(r.doc.sections.flatMap((s) => s.sentences).every((x) => x.quoted && r.doc.facts[x.refs[0] - 1].text === x.text));
  assert.ok(steps.some((s) => s.errors.some((e) => e.code === "short")), "the shortfall is said, not padded");
});

test("what the model makes up never reaches the page", async () => {
  const inventive = async (messages) => messages[0].content.split("\n\n")[0].split("\n").join(" ") + " Many people say it is the most beautiful bridge in the whole world.";
  const r = await runEssay("write an essay about the Alder Bridge", stubs(inventive));
  assert.ok(!r.html.includes("beautiful"));
  assert.ok(!r.files[0].text.includes("beautiful"));
});

test("making it longer uses only sentences not yet used", async () => {
  const echo = async (messages) => messages[0].content.split("\n\n")[0].split("\n").join(" ");
  const r = await runEssay("write an essay about the Alder Bridge", stubs(echo));
  const before = r.doc.sections.flatMap((s) => s.sentences).length;
  const steps = [];
  assert.equal(await extendEssay(r.doc, "make it longer", { complete: echo, searchWeb: async () => ({ pages: [], passages: [] }), onStep: (s) => steps.push(s) }), 0);
  assert.equal(r.doc.sections.flatMap((s) => s.sentences).length, before);
  assert.equal(steps[0].errors[0].code, "no ground");
});

test("stopping mid-paragraph ends the essay as stopped, not as a failure", async () => {
  const ac = new AbortController();
  const stopped = async () => { ac.abort(); throw new Error("aborted"); };
  const r = await runEssay("write an essay about the Alder Bridge", { ...stubs(stopped), signal: ac.signal });
  assert.deepEqual([r.ok, r.why], [false, "stopped"]);
});

test("the closing lists of links are never prose, and a subsection is a heading of its own", () => {
  const got = paragraphsOf(`${ARTICLE}`);
  assert.ok(!got.some((p) => p.sentences.some((s) => s.includes("A map of"))));
  const deep = paragraphsOf("== History ==\n=== Building ===\nThe masons began the first pier of the bridge in the summer of 1818.");
  assert.deepEqual(deep.map((p) => [p.top, p.h]), [["History", "Building"]]);
});

test("the words an ask adds to the title point at the part wanted", () => {
  const facts = paragraphsOf(ARTICLE).flatMap((p) => p.sentences.map((text) => ({ text, h: p.h, top: p.top })));
  assert.deepEqual([...partAsked(facts, "the floods of the Alder Bridge", "Alder Bridge")].map((i) => facts[i].top), ["Overview", "Overview", "Floods", "Floods"]);
  assert.equal(partAsked(facts, "the Alder Bridge", "Alder Bridge"), null);
});

test("when the encyclopedia does not answer, the lane says so, and takes from the web only what names the subject", async () => {
  const steps = [];
  const page = { url: "https://example.org/b", ref: "Bridges of the Wen | Site", text: "Home World History all the great chapters of the human story told daily. The Alder Bridge crosses the river Wen at the town of Corby. The Alder Bridge was opened to carts and walkers in 1822. Its five arches of the Alder Bridge are grey limestone from upstream. The Alder Bridge lost a parapet in the flood of 1871." };
  const echo = async (messages) => messages[0].content.split("\n\n")[0];
  const r = await runEssay("write an essay about the Alder Bridge", { complete: echo, findArticles: async () => { throw new Error("Wikipedia answered 429."); }, searchWeb: async () => ({ pages: [page], passages: [] }), onStep: (x) => steps.push(x) });
  assert.equal(steps[0].errors[0].msg, "Wikipedia answered 429.");
  assert.ok(!r.files[0].text.includes("great chapters"));
});

test("a sentence of the model's shows what it was written from", async () => {
  const joined = async (messages) => messages[0].content.split("\n\n")[0].split("\n").slice(1).join(" ").split(". It was").join(", and it was");
  const r = await runEssay("write an essay about the Alder Bridge", stubs(joined));
  assert.ok(r.html.includes('title="written from: The Alder Bridge is a stone bridge'), "hover carries the source sentences");
});
