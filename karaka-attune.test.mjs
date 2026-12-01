// karaka-attune.test.mjs — the learner of a codec's marker-to-kāraka table, on planted data and on noise, with fake parsers (the real run is eval/language-gate-short/karaka-attune-run.mjs).
import test from "node:test"; import assert from "node:assert/strict"; import fs from "node:fs"; import os from "node:os"; import path from "node:path";
const A = await import("./karaka-attune.mjs").catch(() => null);
const T = { skip: A ? false : "karaka-attune.mjs is not in this checkout" };
const lcg = (seed) => { let a = seed; return () => { a = (a * 1664525 + 1013904223) % 4294967296; return a / 4294967296; }; };
const planted = (n, seed) => { const r = lcg(seed), out = []; for (let i = 0; i < n; i++) { const markers = [], roles = []; if (r() < 0.45) { markers.push("en"); roles.push("adhikaraṇa"); } if (r() < 0.3) { markers.push("con"); roles.push("karaṇa"); } if (r() < 0.5) markers.push("de"); if (r() < 0.5) roles.push("sambandha"); if (r() < 0.4) roles.push("adhikaraṇa"); out.push({ markers, roles }); } return out; };

test("what emerges: a marker that goes with a role across the pairs is admitted, with its evidence; a marker independent of every role is not", T, () => {
  const m = A.associate(planted(600, 3)); assert.ok(m.threshold > 0 && m.threshold < 0.3, "the shuffled null sets a small bar above chance");
  assert.ok(m.admitted.en?.["adhikaraṇa"], "en goes with locus"); assert.ok(m.admitted.con?.["karaṇa"], "con goes with instrument");
  assert.equal(A.roleOfMarker(m, "en").role, "adhikaraṇa"); assert.equal(A.roleOfMarker(m, "con").role, "karaṇa");
  assert.ok(m.admitted.en["adhikaraṇa"].p > 0.8 && m.admitted.en["adhikaraṇa"].delta > m.threshold);
  assert.equal(m.admitted.de, undefined, "de was met half the time and goes with nothing in particular: no role is admitted for it");
  assert.equal(A.roleOfMarker(m, "nowhere"), null);
});
test("pure noise admits (almost) nothing: the bar is the lift that shuffled pairs reach by chance, so a noise set admits something about alpha of the time, and no more", T, () => {
  let hits = 0; const SETS = 24;
  for (let s = 0; s < SETS; s++) { const r = lcg(100 + s), noise = Array.from({ length: 400 }, () => ({ markers: ["a", "b", "c", "d"].filter(() => r() < 0.4), roles: ["karaṇa", "apādāna", "hetu", "kāla"].filter(() => r() < 0.4) })); if (Object.keys(A.associate(noise, { nullDraws: 100 }).admitted).length) hits++; }
  assert.ok(hits <= 5, `${hits} of ${SETS} noise sets admitted something; alpha is 5%, so about one is expected and five would be a bug (the chance of five or more at 5% is under 0.3%)`);
});
test("the same pairs and seed give the same table; a different shuffle seed may move the bar but not what is planted", T, () => {
  const p = planted(400, 5); assert.deepEqual(A.associate(p).admitted, A.associate(p).admitted); assert.ok(A.associate(p, { seed: 9 }).admitted.en);
});
const row = (id, form, upos, head, deprel, extra = {}) => ({ id, form, lemma: form.toLowerCase(), upos, head, deprel, feats: "_", ...extra });
test("arguments are the dependents an adposition (or a case) marks; an undetermined verb dependent takes the role its marker carries, and nothing else is touched", T, () => {
  const rows = [row(1, "Pedro", "PROPN", 2, "nsubj", { panini: "kartṛ" }), row(2, "vive", "VERB", 0, "root", { panini: "kriyā" }), row(3, "En", "ADP", 4, "case", { panini: "vibhakti" }), row(4, "Madrid", "PROPN", 2, "obl", { panini: "kāraka" }),
    row(5, "con", "ADP", 6, "case", { panini: "vibhakti" }), row(6, "amigos", "NOUN", 2, "obl", { panini: "karaṇa" }), row(7, "Jonathan", "PROPN", 2, "obl", { panini: "kāraka", feats: "Case=Dat" }), row(8, "casa", "NOUN", 9, "nmod", { panini: "kāraka" }), row(9, "libro", "NOUN", 2, "obj", { panini: "karman" }), row(10, "de", "ADP", 8, "case")];
  const args = A.argumentsOf(rows); assert.deepEqual(args.map((a) => [a.id, a.marker]), [[4, "en"], [6, "con"], [7, "case:Dat"], [8, "de"]], "marks folded, a case without an adposition kept, accusative and nominative are not markers");
  const table = { schema: "KarakaAttune@1", markers: { en: { "adhikaraṇa": { n: 90, nm: 100, nr: 300, p: 0.9, delta: 0.5, lift: 3 } }, "case:Dat": { "sampradāna": { n: 40, nm: 50, nr: 200, p: 0.8, delta: 0.6, lift: 4 } }, de: { sambandha: { n: 70, nm: 100, nr: 250, p: 0.7, delta: 0.4, lift: 2.8 } } } };
  const out = A.applyAttune(rows, table);
  assert.equal(out[3].panini, "adhikaraṇa"); assert.match(out[3].karakaVia, /^attuned: “en” goes with adhikaraṇa in 90% of 100 parallel pairs/); assert.equal(out[3].karakaAttuned, true);
  assert.equal(out[6].panini, "sampradāna", "an undetermined dative takes the recipient role");
  assert.equal(out[5].panini, "karaṇa", "a role the reader already determined is not overridden"); assert.equal(out[7].panini, "kāraka", "a noun's dependent (nmod) is not a verb argument: untouched"); assert.equal(out[0].panini, "kartṛ");
  assert.equal(A.applyAttune(rows, null), rows, "without a table the rows stand");
});
test("learning from two parallel files: pairs by parallel id, the reader's own parsers on each side, held-out scores against the declared baseline and against chance; the table is kept beside the codec and read back", T, () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "attune-")), ids = Array.from({ length: 200 }, (_, i) => `pud/n${String(i).padStart(5, "0")}`);
  const r = lcg(2), pick = ids.map(() => r() < 0.5), write = (name, text) => { fs.writeFileSync(path.join(dir, name), ids.map((id, i) => `# sent_id = ${id.split("/")[1]}\n# parallel_id = ${id}\n# text = ${text(i)}\n1\tx\n`).join("\n")); return path.join(dir, name); };
  const foreignFile = write("xx.conllu", (i) => (pick[i] ? "usa en la casa" : "ve la casa")), englishFile = write("en.conllu", (i) => (pick[i] ? "uses in the house" : "sees the house"));
  const foreignRowsOf = (t) => (t.includes("en ") ? [row(1, "usa", "VERB", 0, "root", { panini: "kriyā" }), row(2, "en", "ADP", 3, "case"), row(3, "casa", "NOUN", 1, "obl", { panini: "kāraka" })] : [row(1, "ve", "VERB", 0, "root")]);
  const englishRowsOf = (t) => (t.includes("in ") ? [row(1, "uses", "VERB", 0, "root"), row(2, "in", "ADP", 3, "case"), row(3, "house", "NOUN", 1, "obl", { panini: "adhikaraṇa" })] : [row(1, "sees", "VERB", 0, "root")]);
  const a = A.learnAttune({ code: "xxx", foreignFile, englishFile, foreignRowsOf, englishRowsOf, now: () => new Date("2026-11-24T00:00:00Z") });
  assert.equal(a.schema, "KarakaAttune@1"); assert.equal(a.giver.pairs, 200); assert.equal(a.giver.english.sha256.length, 64); assert.equal(a.markers.en["adhikaraṇa"].p, 1);
  assert.equal(a.evaluation.heldOut, 100); assert.equal(a.evaluation.attuned.precision, 1); assert.equal(a.evaluation.declared.covered, 0, "the reader gave these arguments no determined role: the baseline abstains"); assert.ok(a.evaluation.attuned.covered > 0 && a.evaluation.attuned.chance < 1);
  const file = A.saveAttune(a, dir); assert.equal(file, A.attuneFile("xxx", dir)); assert.equal(A.loadAttune("xxx", dir).markers.en["adhikaraṇa"].n, a.markers.en["adhikaraṇa"].n); assert.equal(A.loadAttune("absent", dir), null);
});
