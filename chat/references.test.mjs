// references.test.mjs — references besides Wikipedia, against stand-in pages: what is read from each, which are asked for which kind of question, and that
// one failing does not silence the rest. No network, no model, no reader.
import { test } from "node:test";
import assert from "node:assert/strict";
import { otherPages, bare } from "./references.mjs";
import { sourceAnswer } from "./source-answer.mjs";

const P = "Plants turn light into chemical energy through a long chain of reactions that happen inside their leaves.";
const pages = {
  "https://www.encyclopedia.com/topic/Photosynthesis.aspx": `<h1 class="doctitle">Photosynthesis</h1><p><sup>1</sup>${P}</p>`,
  "https://plato.stanford.edu/entries/free-will/": `<h1>Free Will</h1><div id="preamble"><p>The term free will has emerged over two millennia as the usual one for a significant kind of control.</p></div>`,
};
const xml = `<nlmSearchResult><list><document url="https://medlineplus.gov/asthma.html"><content name="title">&lt;span&gt;Asthma&lt;/span&gt;</content><content name="FullSummary">&lt;p&gt;Asthma is a chronic lung disease that affects your airways, the tubes that carry air in and out of your lungs.&lt;/p&gt;</content></document></list></nlmSearchResult>`;
const seen = [];
const getText = async (url) => { seen.push(new URL(url).hostname); return url.startsWith("https://wsearch.nlm.nih.gov") ? xml : pages[url] ?? null; };

test("markup comes off", () => { assert.equal(bare("<p>Salt &amp; <b>sea</b> water<sup>2</sup> .</p>"), "Salt & sea water."); });
test("each reference is read under its own name, and only the kinds asked of it are asked", async () => {
  seen.length = 0;
  const g = await otherPages({ topics: ["Photosynthesis"], getText });
  assert.deepEqual(g.map((x) => [x.source, x.title]), [["Encyclopedia.com", "Photosynthesis"]]); assert.ok(g[0].text.startsWith("Plants turn light"));
  assert.deepEqual([...new Set(seen)], ["www.encyclopedia.com"], "a general question asks no health or philosophy service");
  const h = await otherPages({ topics: ["Asthma"], kind: "health", getText });
  assert.deepEqual(h.map((x) => [x.source, x.title]), [["MedlinePlus", "Asthma"]]);
  const f = await otherPages({ topics: ["free will"], kind: "philosophy", getText });
  assert.ok(f.some((x) => x.source === "Stanford Encyclopedia of Philosophy" && x.title === "Free Will"));
});
test("Wikipedia failing leaves the others to answer, quoted under their name", async () => {
  const rows = [{ upos: "PRON", form: "What", lemma: "what" }, { upos: "AUX", form: "is", lemma: "be" }, { upos: "NOUN", form: "photosynthesis", lemma: "photosynthesis" }];
  const limited = async () => { throw Object.assign(new Error("HTTP 429"), { rate: true }); };
  const r = await sourceAnswer("What is photosynthesis?", { rows, getJson: limited, getText, split: (x) => [x], thought: async () => ({ article: "Photosynthesis", kind: "general" }), pick: async () => 1, rank: async (q, x) => x });
  assert.equal(r.ok, true); assert.equal(r.source, "Encyclopedia.com"); assert.match(r.quote, /Plants turn light/);
});
test("nothing anywhere, with Wikipedia limited, says it was limited", async () => {
  const limited = async () => { throw Object.assign(new Error("HTTP 429"), { rate: true }); };
  const r = await sourceAnswer("What is a quux?", { rows: [{ upos: "NOUN", form: "quux", lemma: "quux" }], getJson: limited, getText: async () => null, split: (x) => [x], thought: async () => ({ article: null, kind: "general" }), pick: async () => 1, rank: async (q, x) => x });
  assert.equal(r.gap, "source_rate_limited");
});
