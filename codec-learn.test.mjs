// codec-learn.test.mjs — learning a codec on a topic: the compositional learner against a hand-transcribed answer key (janus's ITU Morse prior), the lookup learner and the nulls, and the hunt for pairs with a fake Wikidata.
import test from "node:test"; import assert from "node:assert/strict"; import fs from "node:fs"; import os from "node:os"; import path from "node:path";
const L = await import("./codec-learn.mjs").catch(() => null);
const T = { skip: L ? false : "codec-learn.mjs is not in this checkout" };
const MORSE = (() => { for (const d of [process.env.KHORA_PRIORS_DIR, path.join(os.homedir(), "Documents", "janus", "priors")].filter(Boolean)) { try { return JSON.parse(fs.readFileSync(path.join(d, "notation-closed_codes-morse.json"), "utf8")); } catch { /* not here */ } } return null; })();
const TM = { skip: !L ? "codec-learn.mjs is not in this checkout" : !MORSE ? "janus's Morse prior (the answer key) is not on this machine" : false };
const SENTENCES = ["the quick brown fox jumps over the lazy dog", "pack my box with five dozen liquor jugs", "sphinx of black quartz judge my vow", "how vexingly quick daft zebras jump", "we hold these truths to be self evident", "a stitch in time saves nine", "all that glitters is not gold", "better late than never", "the early bird catches the worm", "actions speak louder than words", "birds of a feather flock together", "every cloud has a silver lining", "fortune favours the bold", "honesty is the best policy", "knowledge is power", "least said soonest mended", "many hands make light work", "no pain no gain", "practice makes perfect", "silence is golden", "time and tide wait for no man", "too many cooks spoil the broth", "waste not want not", "you cannot judge a book by its cover"];
const lcg = (seed) => { let a = seed; return () => { a = (a * 1664525 + 1013904223) % 4294967296; return a / 4294967296; }; };

test("a compositional codec is learned from aligned pairs alone, and checked against the hand-transcribed ITU table it never saw", TM, () => {
  const key = new Map(MORSE.signals.filter((s) => s.class === "letter").map((s) => [s.char.toLowerCase(), s.signal])); key.set(" ", "/");
  const pairs = SENTENCES.map((a) => ({ a, b: [...a].map((c) => key.get(c)).join(" ") }));
  const l = L.learnCompositional(pairs);
  assert.equal(l.alignment, "arrival-index", "the two streams arrive one-to-one in order"); assert.equal(l.consistency, 1);
  const table = new Map(l.table); let right = 0, total = 0; for (const [c, sig] of key) { if (!table.has(c)) continue; total++; if (table.get(c) === sig) right++; }
  assert.equal(right, total); assert.ok(total >= 24, `${total} of the 27 symbols were met in this small corpus and every one matches the ITU table`);
  assert.equal(l.roundTrip.encodeExact, 1); assert.equal(l.roundTrip.decodeExact, 1); assert.ok(l.roundTrip.beatsNull); assert.ok(l.roundTrip.nullBest < 0.2, "shuffled pairs encode almost nothing");
});
test("shuffled pairs are not a codec: with the encoded sides mixed up nothing is learned that survives the null, and the codec test says so", TM, () => {
  const key = new Map(MORSE.signals.filter((s) => s.class === "letter").map((s) => [s.char.toLowerCase(), s.signal])); key.set(" ", "/"); const r = lcg(5);
  const bs = SENTENCES.map((a) => [...a].map((c) => key.get(c)).join(" ")), perm = bs.map((_, i) => i).sort(() => r() - 0.5), pairs = SENTENCES.map((a, i) => ({ a, b: bs[perm[i]] }));
  const l = L.learnCompositional(pairs); assert.equal(l.roundTrip.beatsNull === true && l.roundTrip.encodeExact > 0.5, false);
});
test("a lookup codec is an explicit table whose round trip is counted: collisions and conflicts are the loss; what emerges between the two sides is measured against a shuffled pairing", T, () => {
  const names = ["Hydrogen", "Helium", "Lithium", "Beryllium", "Boron", "Carbon", "Nitrogen", "Oxygen", "Fluorine", "Neon", "Sodium", "Magnesium", "Aluminium", "Silicon", "Phosphorus", "Sulfur", "Chlorine", "Argon", "Potassium", "Calcium", "Scandium", "Titanium", "Vanadium", "Chromium", "Manganese"];
  const syms = ["H", "He", "Li", "Be", "B", "C", "N", "O", "F", "Ne", "Na", "Mg", "Al", "Si", "P", "S", "Cl", "Ar", "K", "Ca", "Sc", "Ti", "V", "Cr", "Mn"], pairs = names.map((a, i) => ({ a, b: syms[i] }));
  const l = L.learnLookup(pairs); assert.equal(l.items, 25); assert.equal(l.roundTrip.loss.exactRoundTrip, 1); assert.equal(l.roundTrip.loss.collisions, 0);
  const dup = L.learnLookup([...pairs, { a: "Nickel", b: "H" }]); assert.equal(dup.roundTrip.loss.collisions, 2, "two names with one code are both counted"); assert.ok(dup.roundTrip.loss.exactRoundTrip < 1);
  const s = L.structureOf(pairs); assert.ok(s.features.firstLetter.admitted, "an element's symbol begins with its name's first letter far more often than a shuffled pairing does"); assert.ok(s.features.subsequence.admitted);
  assert.equal(s.format.maxLength, 2); assert.deepEqual(s.format.classes, ["lower", "upper"]);
});
const WIKIDATA = (rows, { datatype = "external-id", id = "P238", label = "IATA airport code" } = {}) => ({ get: async (url) => { if (url.includes("wbsearchentities")) return { search: [{ id, label, description: "three-letter identifier of an airport", datatype }, { id: "P1", label: "other", datatype: "wikibase-item" }] }; if (url.includes("sparql")) return { results: { bindings: rows.map(([a, b]) => ({ label: { value: a }, value: { value: b } })) } }; throw new Error("HTTP 404"); } });
test("the hunt finds the pairs by itself: the property the topic names, its datatype read, a read-only query; no property, no guess; a source that does not answer is a typed gap", T, async () => {
  const rows = [["Heathrow Airport", "LHR"], ["Gatwick Airport", "LGW"], ["John F. Kennedy International Airport", "JFK"], ["Los Angeles International Airport", "LAX"]];
  const h = await L.huntPairs("IATA airport code", WIKIDATA(rows)); assert.equal(h.status, "found"); assert.equal(h.source.property, "P238"); assert.equal(h.source.licence, "CC0 (Wikidata)"); assert.equal(h.pairs.length, 4); assert.ok(h.trail.some((t) => t.step === "sparql" && t.pairs === 4));
  const none = await L.huntPairs("metaphor", WIKIDATA([], { datatype: "wikibase-item" })); assert.equal(none.gap, "no_pairs"); assert.match(none.why, /nothing to pair/);
  const down = await L.huntPairs("anything", { get: async () => { throw new Error("offline"); } }); assert.equal(down.gap, "source_unreachable");
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "pairs-")), f = path.join(dir, "x.tsv"); fs.writeFileSync(f, "alpha\t.-\nbravo\t-...\n"); assert.deepEqual((await L.huntPairs("x", { file: f })).pairs, [{ a: "alpha", b: ".-" }, { a: "bravo", b: "-..." }]);
});
test("the whole loop: found, learned, tested, judged by the owner's codec test, checked against an independent giver, kept as a source, and used", T, async () => {
  const names = ["Hydrogen", "Helium", "Lithium", "Beryllium", "Boron", "Carbon", "Nitrogen", "Oxygen", "Fluorine", "Neon", "Sodium", "Magnesium", "Aluminium", "Silicon", "Phosphorus", "Sulfur", "Chlorine", "Argon"], syms = ["H", "He", "Li", "Be", "B", "C", "N", "O", "F", "Ne", "Na", "Mg", "Al", "Si", "P", "S", "Cl", "Ar"];
  const giver = { name: "an independent table", check: (p) => (syms[names.indexOf(p.a)] === p.b ? true : names.includes(p.a) ? false : null) };
  const l = await L.learnCodec({ topic: "element symbol", giver }, WIKIDATA(names.map((n, i) => [n, syms[i]]), { id: "P246", label: "element symbol" }));
  assert.equal(l.status, "learned"); assert.equal(l.shape, "lookup"); assert.equal(l.test.standing, "codec"); assert.equal(l.check.rate, 1); assert.equal(l.source.property, "P246"); assert.equal(l.dataHash.length, 64);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "learned-")), kept = L.keepLearned(l, dir), src = JSON.parse(fs.readFileSync(kept.file, "utf8"));
  assert.equal(src.schema, "CodecSources@1"); assert.equal(src.standing, "candidate"); assert.equal(src.giver.licence, "CC0 (Wikidata)"); assert.equal(src.codecTest.standing, "codec"); assert.deepEqual(L.listLearned(dir).map((x) => x.id), [kept.id]);
  assert.equal(L.useLearned(src, "Helium", "encode"), "He"); assert.equal(L.useLearned(src, "He", "decode"), "helium"); assert.equal(L.useLearned(src, "Unobtainium", "encode"), null, "a name the table does not hold is a gap, never a guess");
  const gap = await L.learnCodec({ topic: "money" }, WIKIDATA([], { datatype: "wikibase-item" })); assert.equal(gap.status, "gap"); assert.equal(gap.test.standing, "analogy");
});
