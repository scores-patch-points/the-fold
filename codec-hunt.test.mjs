// codec-hunt.test.mjs — the hunt for a codec, with a fake GitHub, a fake fetch and a fake builder (nothing is downloaded or trained). The real build is measured in eval/language-gate-short (RESULTS.md, "Go and find the codec").
import test from "node:test"; import assert from "node:assert/strict"; import fs from "node:fs"; import os from "node:os"; import path from "node:path"; import { EventEmitter } from "node:events";
const M = await import("./codec-hunt.mjs").catch(() => null);
const T = { skip: M ? false : "codec-hunt.mjs is not in this checkout" };
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), "codec-hunt-"));
const STEMS = ["eng", "spa", "por", "ita", "fra"];

test("the pasted test: a codec has an explicit rule, both functions, a convention and a round trip that was checked with its loss stated; most of it without that is loose; the rest is an analogy", T, () => {
  const strong = { pair: true, encoder: true, decoder: true, reason: "storage and transmission", convention: "the codon table", explicit: true, roundTrip: { checked: true, loss: 0 } };
  for (const [what, f] of [["the genetic code", strong], ["Braille", strong], ["a map projection", { ...strong, roundTrip: { checked: true, loss: { areaDistortion: "quantified" } } }]]) assert.equal(M.judgeCodec(f).standing, "codec", what);
  assert.equal(M.judgeCodec({ ...strong, explicit: false, roundTrip: { checked: false } }).standing, "loose", "neural coding or a waggle dance: stages inferred from outside, no checked round trip");
  assert.equal(M.judgeCodec({ ...strong, roundTrip: { checked: false } }).standing, "loose", "a table whose round trip nobody has run yet");
  for (const [what, f] of [["natural language as a whole", { pair: false, reason: "communication", convention: "context" }], ["metaphor", { pair: false, convention: "diffuse" }], ["money", { pair: false, reason: "value", convention: "a protocol" }], ["a heuristic inside one mind", { pair: true, reason: "compression" }]]) assert.equal(M.judgeCodec(f).standing, "analogy", what);
  assert.match(M.judgeCodec({ pair: false }).why, /analogy only/);
});
test("a treebank's licence: a parser is derived from it, so no-derivatives is refused; non-commercial is kept here and never redistributed; an unread licence is refused", T, () => {
  assert.deepEqual([M.licenceGate("CC BY-SA 4.0").ok, M.licenceGate("CC BY-SA 4.0").redistribute], [true, true]);
  assert.deepEqual([M.licenceGate("CC BY-NC-SA 3.0").ok, M.licenceGate("CC BY-NC-SA 3.0").redistribute], [true, false]);
  assert.equal(M.licenceGate("CC BY-NC-ND 4.0").ok, false); assert.equal(M.licenceGate(null).ok, false);
});
test("a language is named by its stem, its English name or a two-letter code; a name nothing knows is no language", T, () => {
  for (const a of ["por", "Portuguese", "portuguese", "pt"]) assert.equal(M.resolveLanguage(a, { stems: STEMS })?.code, "por", a);
  assert.equal(M.resolveLanguage("klingon", { stems: STEMS }), null);
});
const gh = (repos) => ({
  getJson: async (url) => { if (url.includes("/search/repositories")) return { items: repos.map((r) => ({ name: r.name, default_branch: "master", archived: false, html_url: `https://github.com/UniversalDependencies/${r.name}` })) };
    const r = repos.find((x) => url.includes(`/${x.name}/contents`)); if (!r) throw new Error("HTTP 404"); return r.files.map((f) => ({ name: f.name, size: f.size, download_url: `https://raw.example/${r.name}/${f.name}` })); },
  getText: async (url) => { const r = repos.find((x) => url.includes(`/${x.name}/`)); return `# Summary\n\n* License: ${r?.licence ?? ""}\n`; },
});
const REPOS = [
  { name: "UD_Portuguese-GSD", licence: "CC BY-SA 4.0", files: [{ name: "pt_gsd-ud-train.conllu", size: 9_000_000 }, { name: "pt_gsd-ud-dev.conllu", size: 1_000_000 }] },
  { name: "UD_Portuguese-Bosque", licence: "CC BY 4.0", files: [{ name: "pt_bosque-ud-train.conllu", size: 7_000_000 }, { name: "pt_bosque-ud-test.conllu", size: 800_000 }] },
  { name: "UD_Portuguese-CINTIL", licence: "CC BY-NC-ND 4.0", files: [{ name: "pt_cintil-ud-train.conllu", size: 20_000_000 }] },
  { name: "UD_Portuguese-PUD", licence: "CC BY-SA 3.0", files: [{ name: "pt_pud-ud-test.conllu", size: 500_000 }] },
];
test("a hunt for a language with no codec searches GitHub read-only, refuses a source that forbids derivatives, skips one with no training split, and ranks the rest by the training text they hold", T, async () => {
  const cache = tmp(), h = await M.huntCodec({ kind: "ud", name: "por" }, { cache, udDirs: [], priorsDir: tmp(), stems: STEMS, manifest: null, ...gh(REPOS) });
  assert.equal(h.schema, "CodecHunt@1"); assert.equal(h.status, "findable"); assert.equal(h.chosen.giver.name, "UD_Portuguese-GSD", "the largest permitted training file");
  assert.deepEqual(h.sources.map((s) => [s.giver.name, s.licenceOk]), [["UD_Portuguese-GSD", true], ["UD_Portuguese-Bosque", true], ["UD_Portuguese-CINTIL", false]]);
  assert.ok(h.trail.some((t) => t.gap === "no_train_split"), "PUD has no training split"); assert.deepEqual(h.plan.map((p) => p.step), ["fetch", "train", "install", "attest", "attune"]); assert.equal(h.plan[0].needs, "download"); assert.equal(h.plan[0].bytes, 10_000_000);
  assert.equal(h.chosen.standing, "candidate"); assert.equal(h.chosen.giver.kind, "treebank"); assert.equal(h.test.standing, "loose", "before a build the codec test is not yet attested");
});
test("a local treebank is buildable without any download; one that forbids derivatives is no answer and the remote search runs; no source at all is the typed gap no_codec_source", T, async () => {
  const dir = tmp(), ud = path.join(dir, "ud"); fs.mkdirSync(path.join(ud, "UD_Italian-TEST"), { recursive: true });
  fs.writeFileSync(path.join(ud, "UD_Italian-TEST", "it_test-ud-train.conllu"), "# sent_id = 1\n"); fs.writeFileSync(path.join(ud, "UD_Italian-TEST", "README.md"), "License: CC BY-NC-SA 3.0\n");
  const ok = await M.huntCodec({ kind: "ud", name: "ita" }, { cache: tmp(), udDirs: [ud], priorsDir: tmp(), stems: STEMS, manifest: null, remote: false });
  assert.equal(ok.status, "buildable"); assert.equal(ok.chosen.needsDownload, false); assert.deepEqual(ok.plan.map((p) => p.step), ["train", "install", "attest", "attune"]);
  fs.writeFileSync(path.join(ud, "UD_Italian-TEST", "README.md"), "License: CC BY-NC-ND 4.0\n");
  const nd = await M.huntCodec({ kind: "ud", name: "ita" }, { cache: tmp(), udDirs: [ud], priorsDir: tmp(), stems: STEMS, manifest: null, getJson: async () => ({ items: [] }), getText: async () => "" });
  assert.equal(nd.status, "gap"); assert.equal(nd.gap, "licence", "the only source forbids derivatives");
  const none = await M.huntCodec({ kind: "ud", name: "ita" }, { cache: tmp(), udDirs: [], priorsDir: tmp(), stems: STEMS, manifest: null, getJson: async () => ({ items: [] }), getText: async () => "" });
  assert.equal(none.gap, "no_codec_source"); assert.match(none.why, /never substituted/);
});
test("held, in progress, unknown language, unknown kind (an analogy), and a code language are each said", T, async () => {
  const cache = tmp(); fs.writeFileSync(path.join(cache, "ud-parser-por-x.json.gz"), "x"); fs.writeFileSync(path.join(cache, "ud-tokenizer-por.json.gz"), "x");   // held: a parser AND its tokenizer (main, 2026-11-30: without one a text is read bare)
  assert.equal((await M.huntCodec({ kind: "ud", name: "por" }, { cache, priorsDir: tmp(), stems: STEMS, remote: false })).status, "have");
  const c2 = tmp(); fs.writeFileSync(path.join(c2, ".vendoring-ita"), "1"); assert.equal((await M.huntCodec({ kind: "ud", name: "ita" }, { cache: c2, priorsDir: tmp(), stems: STEMS, remote: false })).status, "in_progress");
  assert.equal((await M.huntCodec({ kind: "ud", name: "klingon" }, { cache: tmp(), priorsDir: tmp(), stems: STEMS, remote: false })).gap, "unknown_language");
  const k = await M.huntCodec({ kind: "natural-language-as-a-whole", name: "english" }, {}); assert.equal(k.gap, "no_kind"); assert.equal(k.test.standing, "analogy");
  const code = await M.huntCodec({ kind: "code", name: "rust" }, { getJson: async () => ({ name: "tree-sitter-rust", license: { spdx_id: "MIT" }, default_branch: "master", html_url: "https://github.com/tree-sitter/tree-sitter-rust" }) });
  assert.equal(code.kind, "code"); assert.equal(code.material, "code"); assert.equal(code.chosen.giver.licence, "MIT"); assert.equal(code.fishable, false);
  assert.equal(M.fishCodec(code, { consent: true }).gap, "kind_not_fishable");
});
const fakeSpawn = (summary, status = 0) => (cmd, args, opts) => { const e = new EventEmitter(); e.stdout = new EventEmitter(); e.stderr = new EventEmitter(); const out = args.find((a) => a.startsWith("--out=")).slice(6), code = args.find((a) => a.startsWith("--code=")).slice(7);
  setImmediate(() => { if (status === 0) { fs.writeFileSync(path.join(out, `ud-parser-${code}-x.json.gz`), "p"); fs.writeFileSync(path.join(out, `ud-tokenizer-${code}.json.gz`), "t"); fs.writeFileSync(path.join(out, `ud-summary-${code}.json`), JSON.stringify(summary)); } else e.stderr.emit("data", "boom"); e.emit("close", status); }); return e; };
const SUMMARY = { code: "por", parser: { heldOut: 1000, words: 20000, upos: 96.1, uas: 85.0, las: 80.2 }, grammar: { heldOut: 300, orderKendallTau: 0.7, formTableHit: 81.3 } };
test("fishing: a download waits for the yes (or for the licence flag); a build writes a receipt that carries the round trip and is admitted as a codec only with both directions scored", T, async () => {
  const cache = tmp(), h = await M.huntCodec({ kind: "ud", name: "por" }, { cache, udDirs: [], priorsDir: tmp(), stems: STEMS, manifest: null, ...gh(REPOS) });
  assert.equal(M.fishCodec(h, { policy: "ask", deps: { cache } }).gap, "consent_needed", "ask first");
  const fetched = [], fetch = async (url) => { fetched.push(url); return { ok: true, status: 200, arrayBuffer: async () => new TextEncoder().encode("# sent_id = 1\n").buffer }; };
  const f = M.fishCodec(h, { consent: true, deps: { cache, fetch, spawn: fakeSpawn(SUMMARY), attune: false } }); assert.equal(f.started, true); assert.ok(fs.existsSync(path.join(cache, ".vendoring-por")), "locked while it builds");
  const receipt = await f.job.done;
  assert.equal(receipt.schema, "UDCodecVendored@1"); assert.equal(receipt.licence, "CC BY-SA 4.0"); assert.equal(receipt.attest.standing, "codec"); assert.equal(receipt.attest.roundTrip.loss.decoder.las, 80.2); assert.equal(receipt.attest.roundTrip.loss.encoder.orderKendallTau, 0.7);
  assert.equal(receipt.giver.name, "UD_Portuguese-GSD"); assert.equal(receipt.standing, "candidate"); assert.equal(fetched.length, 2, "train and dev"); assert.ok(fs.existsSync(path.join(cache, "ud", "UD_Portuguese-GSD", "pt_gsd-ud-train.conllu")));
  assert.ok(!fs.existsSync(path.join(cache, ".vendoring-por")), "unlocked"); assert.ok(fs.existsSync(path.join(cache, "vendored-por.json"))); assert.equal(M.jobOf("por").state, "done");
  // the receipt is the one janus's vendor-ud-codec.mjs writes, so it recognises the work (and a held codec is found by codecStatus)
  const again = await M.huntCodec({ kind: "ud", name: "por" }, { cache, priorsDir: tmp(), stems: STEMS, remote: false }); assert.equal(again.status, "have"); assert.equal(again.test.standing, "codec");
});
test("fishing: the licence flag lets it fetch on its own only where the licence permits; a failed build says so and unlocks; a receipt without the way back is only loose", T, async () => {
  const mk = async () => { const cache = tmp(); return [cache, await M.huntCodec({ kind: "ud", name: "por" }, { cache, udDirs: [], priorsDir: tmp(), stems: STEMS, manifest: null, ...gh(REPOS) })]; };
  const fetch = async () => ({ ok: true, status: 200, arrayBuffer: async () => new TextEncoder().encode("x").buffer });
  let [cache, h] = await mk(); const f = M.fishCodec(h, { policy: "licence", deps: { cache, fetch, spawn: fakeSpawn(SUMMARY), attune: false } }); assert.equal(f.started, true); await f.job.done;
  [cache, h] = await mk(); const forbidden = { ...h, chosen: { ...h.chosen, licenceOk: false, licenceWhy: "no derivatives" } }; assert.equal(M.fishCodec(forbidden, { policy: "licence", consent: true, deps: { cache } }).gap, "licence");
  [cache, h] = await mk(); const bad = M.fishCodec(h, { consent: true, deps: { cache, fetch, spawn: fakeSpawn({}, 1), attune: false } }); const r = await bad.job.done; assert.equal(r.gap, "build_failed"); assert.equal(M.jobOf("por").state, "failed"); assert.ok(!fs.existsSync(path.join(cache, ".vendoring-por")));
  [cache, h] = await mk(); const half = M.fishCodec(h, { consent: true, deps: { cache, fetch, spawn: fakeSpawn({ parser: SUMMARY.parser }), attune: false } }); assert.equal((await half.job.done).attest.standing, "loose", "no way back scored: not admitted as a codec");
});
test("a codec the manifest points at is a source that needs a download; its pin is carried, and a licence that forbids derivatives is still refused", T, async () => {
  const manifest = { codecs: { ita: { treebank: "UD_Italian-ISDT", licence: "CC BY-NC-SA 3.0", redistribute: false, source: { repo: "UniversalDependencies/UD_Italian-ISDT", ref: "master", file: "it_isdt-ud-train.conllu", sha256: "ab".repeat(32) } } } };
  const h = await M.huntCodec({ kind: "ud", name: "ita" }, { cache: tmp(), udDirs: [], priorsDir: tmp(), stems: STEMS, manifest, remote: false });
  assert.equal(h.status, "findable"); assert.equal(h.chosen.via, "manifest"); assert.equal(h.chosen.dataHash, "ab".repeat(32)); assert.deepEqual(h.chosen.where.remote.files, ["it_isdt-ud-train.conllu", "it_isdt-ud-dev.conllu", "it_isdt-ud-test.conllu"]);
  const nd = await M.huntCodec({ kind: "ud", name: "ita" }, { cache: tmp(), udDirs: [], priorsDir: tmp(), stems: STEMS, manifest: { codecs: { ita: { ...manifest.codecs.ita, licence: "CC BY-NC-ND 4.0" } } }, remote: false });
  assert.equal(nd.gap, "licence");
});
