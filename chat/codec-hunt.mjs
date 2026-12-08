// codec-hunt.mjs — GO AND FIND THE CODEC IT NEEDS, on the fly (the owner, 2026-11-24: "give it the ability to go FIND the parses it needs ... teaching it to fish, finding any codec it might need, not just for NL").
//
// THE DESIGN IS THE OWNER'S (janus native/organs/codec-for.mjs, priors/codec-sources.json): a language has no discrete codec, it is COMPUTED on the fly from SOURCES, each one learned codec with a named giver, a scope, a data hash and a
// standing; a context no source covers is the typed gap `no_codec_source`; another language's source is never used and no English hub is assumed. So the currency here is a SOURCE, never "the Portuguese codec": a hunt returns the sources
// it found for a context, ranked, and fishing one computes it into the local codec cache with a receipt that names its giver, licence and data hash (the same receipt janus's vendor-ud-codec.mjs writes, so each recognises the other's work).
//
// THE TEST FOR WHAT COUNTS AS A CODEC (the owner's, pasted 2026-11-24): two representations of the same information; an encoder by a rule; a decoder back, exactly or approximately; a reason (compression, transmission, storage,
// protection, readability by a particular receiver); a shared convention. The rule of thumb: someone could write the two functions and test that decode(encode(x)) gets back to x, or close enough with the loss characterised.
// Everything else is a codec by analogy. judgeCodec applies it: "codec" needs an explicit rule and a round trip that was CHECKED with its loss stated (a trained parser and the grammar's way back, scored on held-out sentences);
// "loose" is a mapping whose decoder or round trip is inferred or not yet checked; "analogy" is not a codec and a hunt for one is a typed gap that names the criteria it fails (natural language as a whole, money, metaphor).
//
// THE LOOP is the chat's one void loop: the gap (no codec for X) is declared, a source is HUNTED (what is held; what is pointed at by janus's manifest; local treebanks; GitHub's UniversalDependencies organisation, read-only), a candidate is
// admitted only by what its kind can attest (a licence that permits a derived parser, not archived, with a training file), nothing is picked silently, and FETCHING is a separate step that waits for the user's yes (FLAG CODEC_FETCH below).
//   kinds: `ud` natural-language parsers from UD treebanks (found, fetched, trained, installed, attested); `code` the code channel's lexical and keyword priors (found and planned; fishing one is not built, and says so).
//   A kind is one entry in KINDS: { material, resolve, status, find, facts, fish }.
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import { priorJson, priorsHome, PRIORS_HOME } from "../../Zenodotus/native/the-fold/prior-source.mjs";
import { codecStatus, codecCache } from "../../Zenodotus/native/adapters/text/grammar-ud.js";
import { availableStems } from "../../Zenodotus/native/the-fold/langid.mjs";

export const HUNT_SCHEMA = "CodecHunt@1", RECEIPT_SCHEMA = "UDCodecVendored@1";
export const CODEC_TEST = Object.freeze({
  source: "the owner, 2026-11-24: a pasted test for what counts as a codec",
  criteria: Object.freeze(["pair", "encoder", "decoder", "reason", "convention"]),
  rule: "someone could, in principle, write the two functions and test that decode(encode(x)) gets back to x (or close enough, with the loss characterised); everything else is a codec by analogy",
});
// ┌─ FLAG: CODEC_FETCH ───────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────┐
// │ What the chat may do about a codec it FOUND but does not hold. "ask" (the default): say what it found (source, licence, size, where it will keep the result) and wait for the user's yes before fetching. "licence": fetch on     │
// │ its own where the source's licence permits a derived parser (the gate Crispr uses for projects: "let it do this on its own, but only if the licence gives it"). The owner's to set: makeThread({ codecFetch }), /codec policy. │
// └────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────┘
export const FETCH_POLICIES = Object.freeze(["ask", "licence"]);
export const DEFAULT_FETCH_POLICY = "ask";
export const DIALS = Object.freeze({
  listed: { value: 5, why: "five candidate treebanks per language: a choice a person can read (as Crispr lists five projects)" },
  timeoutMs: { value: 10000, why: "a read-only metadata request that does not answer in ten seconds is a typed gap, never a stalled chat" },
});

const mb = (bytes) => `${(bytes / 1048576).toFixed(1)} MB`;
const tail = (s, n = 600) => String(s ?? "").slice(-n);

/** judgeCodec(facts) -> { standing: "codec" | "loose" | "analogy", met, missing, explicit, roundTrip, why }: the pasted test, applied. */
export function judgeCodec(facts = {}) {
  const { explicit = false, roundTrip = null } = facts, met = CODEC_TEST.criteria.filter((c) => !!facts[c]), missing = CODEC_TEST.criteria.filter((c) => !facts[c]);
  const checked = !!roundTrip?.checked && roundTrip.loss !== undefined && roundTrip.loss !== null;
  const standing = explicit && missing.length === 0 && checked ? "codec" : facts.pair && (facts.encoder || facts.decoder) && met.length >= 3 ? "loose" : "analogy";
  const why = standing === "codec" ? "an explicit rule, both functions, a shared convention and a round trip that was checked with its loss stated"
    : standing === "loose" ? `most of the criteria hold (${met.join(", ")}) but ${!explicit ? "the mapping is not an explicit rule" : !checked ? "the round trip has not been checked and its loss is not stated" : `${missing.join(", ")} is missing`}`
    : `a codec by analogy only: ${missing.join(", ") || "no round trip"} not met${facts.pair ? "" : ", and there is no second representation of the same information to recover"}`;
  return { standing, met, missing, explicit: !!explicit, roundTrip: roundTrip ?? { checked: false }, why };
}

// ---- reading what is on disk -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------
const readJson = (f) => { try { return JSON.parse(fs.readFileSync(f, "utf8")); } catch { return null; } };
const receiptOf = (code, cache) => path.join(cache, `vendored-${code}.json`), lockOf = (code, cache) => path.join(cache, `.vendoring-${code}`), summaryOf = (code, cache, priors) => readJson(path.join(cache, `ud-summary-${code}.json`)) ?? readJson(path.join(priors ?? "", `ud-summary-${code}.json`));
const lineValue = (text, key) => { for (const line of String(text ?? "").split("\n")) { const i = line.toLowerCase().indexOf(key.toLowerCase()); if (i >= 0) { const v = line.slice(i + key.length).split("*").join("").split("`").join("").trim(); if (v) return v; } } return null; };
/** the treebank's licence as its README states it ("License: CC BY-SA 4.0"), and what that licence allows of a PARSER TRAINED FROM IT on this machine: any licence but a no-derivatives one (a parser is derived); redistribution only without NC or ND */
export function licenceGate(licence) {
  if (!licence) return { ok: false, redistribute: false, why: "the treebank states no licence I could read" };
  const tokens = String(licence).toUpperCase().split(/[\s,;/-]+/).filter(Boolean);   // regex-ok: a licence name (CC BY-NC-ND 3.0), not language
  if (tokens.includes("ND")) return { ok: false, redistribute: false, why: `${licence} forbids derivatives, and a trained parser is derived from the treebank` };
  return { ok: true, redistribute: !tokens.includes("NC"), why: `${licence} permits a parser trained from it for use on this machine${tokens.includes("NC") ? " (non-commercial: kept here, never redistributed)" : ""}` };
}

// ---- which language -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------
const nameOf = (code) => { try { return new Intl.DisplayNames(["en"], { type: "language" }).of(code) ?? null; } catch { return null; } };
/** resolveLanguage("Portuguese" | "por" | "pt") -> { code, name } | null: by the stems the identifier knows (their names in English), a three-letter stem, or a two-letter code through the same names */
export function resolveLanguage(arg, { stems = availableStems() } = {}) {
  const want = String(arg ?? "").trim().toLowerCase(); if (!want) return null;
  const all = [...new Set([...stems, "eng"])];
  const byStem = all.find((s) => s.toLowerCase() === want); if (byStem) return { code: byStem, name: nameOf(byStem) ?? byStem };
  const byName = all.find((s) => (nameOf(s) ?? "").toLowerCase() === want); if (byName) return { code: byName, name: nameOf(byName) };
  if (want.length === 2) { const n = (nameOf(want) ?? "").toLowerCase(), hit = n && n !== want ? all.find((s) => (nameOf(s) ?? "").toLowerCase() === n) : null; if (hit) return { code: hit, name: nameOf(hit) }; }
  return null;
}

// ---- the `ud` kind -----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------
const udDirs = (cache) => [...new Set([process.env.KHORA_UD_DIR, PRIORS_HOME?.root ? path.join(PRIORS_HOME.root, "ud-treebanks") : null, path.join(cache, "ud")].filter(Boolean))];
const sourceId = (code, tb) => `${code}-${(String(tb).startsWith("UD_") ? String(tb).slice(3) : String(tb)).toLowerCase().split("_").join("-")}`;
function localSources(lang, cache, dirs = null) {
  const prefix = `UD_${String(lang.name).split(" ").join("_")}-`, out = [];
  for (const base of dirs ?? udDirs(cache)) {
    let names = []; try { names = fs.readdirSync(base).filter((n) => n.startsWith(prefix)); } catch { continue; }
    for (const n of names) {
      let files = []; try { files = fs.readdirSync(path.join(base, n)); } catch { continue; }
      const train = files.find((f) => f.endsWith("-ud-train.conllu")); if (!train) continue;
      const lic = lineValue(fs.existsSync(path.join(base, n, "README.md")) ? fs.readFileSync(path.join(base, n, "README.md"), "utf8") : "", "License:"), gate = licenceGate(lic), bytes = fs.statSync(path.join(base, n, train)).size;
      out.push({ id: sourceId(lang.code, n), material: "text", language: lang.code, variety: null, period: null, giver: { kind: "treebank", name: n, licence: lic }, standing: "candidate", standingBasis: "learned from a treebank: a nomination, never given", where: { local: path.join(base, n), udDir: base, dir: n }, dataFile: train, dataBytes: bytes, licenceOk: gate.ok, redistribute: gate.redistribute, licenceWhy: gate.why, needsDownload: false, via: "local" });
    }
  }
  return out;
}
function pointedSource(lang, manifest) {
  const row = manifest?.codecs?.[lang.code]; if (!row?.source?.file) return null;
  const gate = licenceGate(row.licence), cut = row.source.file.lastIndexOf("-ud-"), prefix = cut > 0 ? row.source.file.slice(0, cut) : row.source.file;   // "it_isdt-ud-train.conllu" -> "it_isdt"
  return { id: sourceId(lang.code, row.treebank), material: "text", language: lang.code, variety: null, period: null, giver: { kind: "treebank", name: row.treebank, licence: row.licence }, standing: "candidate", standingBasis: "pointed at by janus's manifest (priors/ud-codecs.json), which pins the file and its hash", where: { remote: { repo: row.source.repo, ref: row.source.ref || "master", files: ["train", "dev", "test"].map((s) => `${prefix}-ud-${s}.conllu`), optional: ["dev", "test"].map((s) => `${prefix}-ud-${s}.conllu`) }, dir: row.treebank }, dataFile: row.source.file, dataHash: row.source.sha256, dataBytes: null, licenceOk: gate.ok, redistribute: row.redistribute === true, licenceWhy: gate.why, needsDownload: true, via: "manifest" };
}
async function remoteSources(lang, deps) {
  const getJson = deps.getJson, getText = deps.getText, trail = deps.trail, org = "UniversalDependencies", prefix = `UD_${String(lang.name).split(" ").join("_")}-`;
  const found = await getJson(`https://api.github.com/search/repositories?q=${encodeURIComponent(`${prefix} in:name org:${org}`)}&per_page=${DIALS.listed.value * 2}`).catch((e) => ({ gap: String(e?.message ?? e) }));
  if (!found?.items) { trail.push({ step: "remote", gap: "search_failed", detail: found?.gap ?? "no answer" }); return []; }
  const repos = found.items.filter((r) => r.name?.startsWith(prefix) && !r.archived).slice(0, DIALS.listed.value); trail.push({ step: "remote", searched: `${prefix}* in ${org}`, candidates: repos.map((r) => r.name) });
  const out = [];
  for (const r of repos) {
    const contents = await getJson(`https://api.github.com/repos/${org}/${r.name}/contents`).catch(() => null); if (!Array.isArray(contents)) { trail.push({ step: "remote", repo: r.name, gap: "contents_unreadable" }); continue; }
    const train = contents.find((f) => f.name.endsWith("-ud-train.conllu")); if (!train) { trail.push({ step: "remote", repo: r.name, gap: "no_train_split" }); continue; }
    const dev = contents.find((f) => f.name.endsWith("-ud-dev.conllu")), test = contents.find((f) => f.name.endsWith("-ud-test.conllu"));
    const readme = await getText(`https://raw.githubusercontent.com/${org}/${r.name}/${r.default_branch || "master"}/README.md`).catch(() => ""), lic = lineValue(readme, "License:"), gate = licenceGate(lic);
    const files = [train, dev, test].filter(Boolean);
    out.push({ id: sourceId(lang.code, r.name), material: "text", language: lang.code, variety: null, period: null, giver: { kind: "treebank", name: r.name, licence: lic }, standing: "candidate", standingBasis: "found by a read-only search of GitHub's UniversalDependencies organisation: a nomination, never given", where: { remote: { repo: `${org}/${r.name}`, ref: r.default_branch || "master", files: files.map((f) => ({ name: f.name, bytes: f.size, url: f.download_url })) }, dir: r.name, url: r.html_url }, dataFile: train.name, dataBytes: train.size, downloadBytes: files.reduce((a, f) => a + (f.size ?? 0), 0), licenceOk: gate.ok, redistribute: gate.redistribute, licenceWhy: gate.why, needsDownload: true, via: "remote" });
  }
  return out;
}
/** the sources, ranked: one whose licence permits a parser first, one already on this machine before one to fetch, then the most training text (a measure of the source, not a number of ours), then its name */
const rank = (a, b) => (b.licenceOk - a.licenceOk) || ((a.needsDownload ? 1 : 0) - (b.needsDownload ? 1 : 0)) || ((b.dataBytes ?? 0) - (a.dataBytes ?? 0)) || String(a.id).localeCompare(String(b.id));
// before a build the two directions are PLANNED (the trainer writes the parser and the grammar's way back); the round trip is what a build then attests
const udFacts = (summary) => ({ pair: true, encoder: summary ? !!summary.grammar : true, decoder: summary ? !!summary.parser : true, reason: "readability by the reader's meaning layer (EOT): text in, meaning out, and the way back", convention: "the Universal Dependencies annotation scheme", explicit: true,
  roundTrip: summary?.parser && summary?.grammar ? { checked: true, loss: { decoder: { heldOut: summary.parser.heldOut, upos: summary.parser.upos, uas: summary.parser.uas, las: summary.parser.las }, encoder: { heldOut: summary.grammar.heldOut, orderKendallTau: summary.grammar.orderKendallTau, formTableHit: summary.grammar.formTableHit } } } : { checked: false } });

export const KINDS = {
  ud: {
    material: "text",
    describe: "a natural language's parser (text to meaning and the way back), trained from a Universal Dependencies treebank",
    async hunt(arg, deps) {
      const trail = deps.trail, cache = deps.cache, priors = deps.priorsDir, lang = resolveLanguage(arg, deps.stems ? { stems: deps.stems } : undefined);
      if (!lang) return { status: "gap", gap: "unknown_language", why: `no language called “${arg}” that the identifier knows`, sources: [] };
      const st = codecStatus(lang.code, { priors, cache }), summary = summaryOf(lang.code, cache, priors);
      trail.push({ step: "held", language: lang.code, held: st.held, why: st.why ?? null });
      if (st.held) return { status: "have", language: lang, sources: [], test: judgeCodec(udFacts(summary)), summary };
      if (fs.existsSync(lockOf(lang.code, cache))) return { status: "in_progress", language: lang, sources: [], why: `a ${lang.name} codec is being built here now (${lockOf(lang.code, cache)})`, job: jobOf(lang.code) };
      const sources = [];
      const pointed = pointedSource(lang, deps.manifest !== undefined ? deps.manifest : priorJson("ud-codecs.json")); trail.push({ step: "manifest", language: lang.code, pointed: !!pointed, licence: pointed?.giver.licence ?? null }); if (pointed) sources.push(pointed);
      const local = localSources(lang, cache, deps.udDirs); trail.push({ step: "local", dirs: deps.udDirs ?? udDirs(cache), found: local.map((s) => s.giver.name) }); sources.push(...local);
      // the remote search runs whenever nothing on hand has a licence that permits a parser (a local treebank that forbids derivatives, like CINTIL, is not an answer)
      if (!sources.some((x) => x.licenceOk) && deps.remote !== false) sources.push(...(await remoteSources(lang, deps)));
      sources.sort(rank);
      const pickable = sources.filter((s) => s.licenceOk), chosen = pickable[0] ?? null;
      for (const s of sources) trail.push({ step: "licence", source: s.id, licence: s.giver.licence, ok: s.licenceOk, why: s.licenceWhy });
      if (!sources.length) return { status: "gap", gap: "no_codec_source", language: lang, why: `no source covers text/${lang.code}: another language's codec is never substituted`, sources: [] };
      if (!chosen) return { status: "gap", gap: "licence", language: lang, why: `every source found for ${lang.name} forbids a derived parser (${sources.map((s) => `${s.giver.name}: ${s.licenceWhy}`).join("; ")})`, sources };
      const plan = [chosen.needsDownload ? { step: "fetch", from: chosen.where.remote.repo, files: (chosen.where.remote.files ?? []).map((f) => (typeof f === "string" ? f : f.name)), bytes: chosen.downloadBytes ?? null, needs: "download" } : null,
        { step: "train", builder: "native/scripts/train-ud-language.mjs", source: chosen.where.dir, note: "a few minutes of local compute; held-out sentences score the parser and the way back" },
        { step: "install", into: cache, files: [`ud-parser-${lang.code}-*.json.gz`, `ud-tokenizer-${lang.code}.json.gz`, `ud-grammar-${lang.code}.json.gz`, `ud-summary-${lang.code}.json`, `vendored-${lang.code}.json`] },
        { step: "attest", test: "the codec test (CODEC_TEST): admitted as a codec only when the held-out scores for both directions are on the receipt" },
        { step: "attune", note: "the kāraka table for its markers, learned from the parallel treebank beside English's (karaka-attune.mjs), when one is on this machine" }].filter(Boolean);
      return { status: chosen.needsDownload ? "findable" : "buildable", language: lang, sources, chosen, plan, test: judgeCodec(udFacts(null)) };
    },
  },
  code: {
    material: "code",
    describe: "a programming language's lexical, keyword and name priors (the code channel's codec)",
    async hunt(arg, deps) {
      const trail = deps.trail, want = String(arg ?? "").trim().toLowerCase(), aliases = { js: "javascript", py: "python", golang: "go", ts: "typescript", rb: "ruby" }, language = aliases[want] ?? want;
      if (!language) return { status: "gap", gap: "unknown_language", why: "no programming language named", sources: [] };
      const held = ["code-lex", "code-kw", "code-name"].map((p) => ({ prior: `${p}-${language}.json`, held: !!priorJson(`${p}-${language}.json`) }));
      trail.push({ step: "held", language, priors: held });
      const facts = { pair: true, encoder: true, decoder: true, reason: "readability by the code reader (lexemes with offsets)", convention: "the language's own lexical grammar", explicit: true, roundTrip: { checked: false } };
      if (held[0].held) return { status: "have", language: { code: language, name: language }, sources: [], test: judgeCodec(facts), held };
      const found = await deps.getJson(`https://api.github.com/repos/tree-sitter/tree-sitter-${language}`).catch(() => null);
      trail.push({ step: "remote", searched: `tree-sitter/tree-sitter-${language}`, found: !!found?.name });
      if (!found?.name) return { status: "gap", gap: "no_codec_source", language: { code: language, name: language }, why: `no code-lex prior is held for ${language} and tree-sitter has no grammar repository of that name`, sources: [] };
      const source = { id: `code-${language}-tree-sitter`, material: "code", language, variety: null, period: null, giver: { kind: "grammar", name: `tree-sitter-${language}`, licence: found.license?.spdx_id ?? null }, standing: "candidate", standingBasis: "found by a read-only lookup of the tree-sitter organisation: a nomination, never given", where: { remote: { repo: `tree-sitter/tree-sitter-${language}`, ref: found.default_branch ?? "master" }, url: found.html_url }, needsDownload: true, licenceOk: !!found.license?.spdx_id && found.license.spdx_id !== "NOASSERTION", redistribute: true, licenceWhy: `licence as GitHub reports it: ${found.license?.spdx_id ?? "none stated"}`, via: "remote" };
      return { status: "findable", language: { code: language, name: language }, sources: [source], chosen: source, plan: [{ step: "fetch", from: source.where.remote.repo, needs: "download" }, { step: "derive", note: "keywords and lexical classes from the grammar, by native/scripts/build-code-keyword-prior.mjs (a LanguageLawPrior@1 is its input)" }, { step: "attest", test: "the round trip of the lexer (lexemes and whitespace give back the text) on a held-out file" }], test: judgeCodec(facts), fishable: false, fishGap: "fishing a code codec is not built: the trail names the builder to run" };
    },
  },
};
export const registerKind = (name, impl) => { KINDS[name] = impl; };

// ---- the hunt ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------
const defaultGetJson = async (url) => { const r = await fetch(url, { headers: { "user-agent": "khora-chat", accept: "application/vnd.github+json" }, signal: AbortSignal.timeout(DIALS.timeoutMs.value) }); if (!r.ok) throw new Error(`HTTP ${r.status} from ${new URL(url).host}`); return r.json(); };
const defaultGetText = async (url) => { const r = await fetch(url, { headers: { "user-agent": "khora-chat" }, signal: AbortSignal.timeout(DIALS.timeoutMs.value) }); if (!r.ok) throw new Error(`HTTP ${r.status}`); return r.text(); };
/** huntCodec({ kind, name }, deps) -> CodecHunt@1: { kind, name, status: "have" | "in_progress" | "buildable" | "findable" | "gap", sources, chosen?, plan?, test, trail }. Reads only: the network is touched by read-only metadata requests (no file is fetched). deps: cache, priorsDir, getJson, getText, remote: false */
export async function huntCodec({ kind = "ud", name } = {}, deps = {}) {
  const trail = [], impl = KINDS[kind];
  if (!impl) { const test = judgeCodec({ pair: false }); return { schema: HUNT_SCHEMA, kind, name, status: "gap", gap: "no_kind", why: `no kind of codec called “${kind}”: ${test.why}`, sources: [], test, trail }; }
  const d = { cache: deps.cache ?? codecCache(), udDirs: deps.udDirs, stems: deps.stems, manifest: deps.manifest, priorsDir: deps.priorsDir ?? priorsHome().dir, getJson: deps.getJson ?? defaultGetJson, getText: deps.getText ?? defaultGetText, remote: deps.remote, trail };
  const r = await impl.hunt(name, d);
  return { schema: HUNT_SCHEMA, kind, name, material: impl.material, ...r, trail };
}

// ---- attuning the kārakas to the codec (karaka-attune.mjs) ---------------------------------------------------------------------------------------------------------------------------------------------------------
/** attuneCodec({ code, name }, deps) -> { ok, attune, file } | { gap, why }: learn the codec's marker-to-kāraka table from the parallel treebank (PUD) of the language beside English's, with the reader's own parsers, and keep it beside the codec.
 *  Local only: when the parallel pair is not on this machine it is the typed gap `no_parallel_source`, which says where it can be had (a download, which waits for a yes). deps: cache, udDirs, karaka, reading (injectable). */
export async function attuneCodec({ code, name } = {}, deps = {}) {
  const cache = deps.cache ?? codecCache(), Name = String(name ?? code).split(" ").join("_"), dirs = deps.udDirs ?? udDirs(cache);
  const find = (dir) => { for (const base of dirs) { try { const f = fs.readdirSync(path.join(base, dir)).find((x) => x.endsWith("-ud-test.conllu")); if (f) return path.join(base, dir, f); } catch { /* not here */ } } return null; };
  const foreignFile = find(`UD_${Name}-PUD`), englishFile = find("UD_English-PUD");
  if (!foreignFile || !englishFile) return { gap: "no_parallel_source", why: `no parallel treebank (UD_${Name}-PUD beside UD_English-PUD) is on this machine; it is on github.com/UniversalDependencies, and fetching it waits for a yes` };
  const A = deps.karaka ?? await import("./karaka-attune.mjs"), R = deps.reading ?? await import("../../Zenodotus/native/reading.js");
  const f = await R.rowsOfFor(code), e = await R.rowsOfFor("eng"); if (f.gap || !f.rowsOf) return { gap: "no_codec", why: String(f.gap) };
  const attune = A.learnAttune({ code, foreignFile, englishFile, foreignRowsOf: (t) => f.rowsOf(t), englishRowsOf: (t) => e.rowsOf(t) });
  return { ok: true, attune, file: A.saveAttune(attune, cache) };
}

// ---- fishing ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------
const JOBS = new Map();
export const jobOf = (code) => (JOBS.get(code) ? { ...JOBS.get(code), done: undefined } : null);
export const jobs = () => [...JOBS.keys()].map(jobOf);
const BUILDER = fileURLToPath(new URL("../../Zenodotus/native/scripts/train-ud-language.mjs", import.meta.url));
const sha256 = (buf) => crypto.createHash("sha256").update(buf).digest("hex");
/** fishCodec(hunt, { consent, policy }) -> { started, job } | { gap }: runs the plan of a `ud` hunt: fetch (only with the user's yes, or where the policy is "licence" and the licence permits), train, attest, write the receipt. It returns at once; job.done resolves when the build ends. */
export function fishCodec(hunt, { consent = false, policy = DEFAULT_FETCH_POLICY, deps = {} } = {}) {
  if (hunt?.kind !== "ud") return { gap: "kind_not_fishable", why: hunt?.fishGap ?? `fishing a ${hunt?.kind} codec is not built` };
  if (!hunt.chosen || !hunt.plan) return { gap: hunt?.status === "have" ? "already_held" : "nothing_to_fish", why: hunt?.why ?? "the hunt found no source to build from" };
  const src = hunt.chosen, code = hunt.language.code, cache = deps.cache ?? codecCache();
  if (src.needsDownload && !(consent === true || (policy === "licence" && src.licenceOk))) return { gap: "consent_needed", why: `fetching ${src.where.remote.repo} (${src.downloadBytes ? mb(src.downloadBytes) : "size unknown"}, ${src.giver.licence ?? "licence unread"}) waits for a yes`, source: src.id };
  if (!src.licenceOk) return { gap: "licence", why: src.licenceWhy };
  fs.mkdirSync(cache, { recursive: true });
  const lock = lockOf(code, cache); try { fs.writeFileSync(lock, String(process.pid), { flag: "wx" }); } catch { return { gap: "codec_vendoring", why: `${code} is already being built (${lock})` }; }
  const job = { code, name: hunt.language.name, source: src.id, state: "starting", startedAt: new Date().toISOString(), log: [] };
  const note = (s) => { job.log.push(s); if (job.log.length > 40) job.log.shift(); };
  job.done = (async () => {
    try {
      let udDir = src.where.udDir ?? path.join(cache, "ud"), dir = src.where.dir;
      const fetched = [];
      if (src.needsDownload) {
        job.state = "fetching"; const into = path.join(udDir, dir); fs.mkdirSync(into, { recursive: true });
        const base = `https://raw.githubusercontent.com/${src.where.remote.repo}/${src.where.remote.ref}`;
        for (const f of src.where.remote.files ?? []) {
          const name = typeof f === "string" ? f : f.name, url = typeof f === "string" ? `${base}/${f}` : f.url ?? `${base}/${f.name}`;
          const r = await (deps.fetch ?? fetch)(url); if (r.status === 404 && src.where.remote.optional?.includes(name)) continue; if (!r.ok) throw Object.assign(new Error(`${url}: HTTP ${r.status}`), { gap: "fetch_failed" });
          const buf = Buffer.from(await r.arrayBuffer()); fs.writeFileSync(path.join(into, name), buf); fetched.push({ name, url, bytes: buf.length, sha256: sha256(buf) }); note(`fetched ${name} (${buf.length} bytes)`);
        }
        if (!fetched.some((f) => f.name === src.dataFile)) throw Object.assign(new Error(`${src.dataFile} is not at ${src.where.remote.repo}`), { gap: "source_moved" });
      }
      job.state = "training"; const t0 = Date.now();
      const args = [`--code=${code}`, `--dir=${dir}`, `--ud=${udDir}`, `--out=${cache}`];
      const out = await new Promise((resolve) => { const c = (deps.spawn ?? spawn)(process.execPath, [deps.builder ?? BUILDER, ...args], { cwd: cache }); let log = ""; c.stdout?.on("data", (b) => { log += b; }); c.stderr?.on("data", (b) => { log += b; }); c.on("close", (status) => resolve({ status, log })); c.on("error", (e) => resolve({ status: -1, log: String(e) })); });
      if (out.status !== 0) throw Object.assign(new Error(tail(out.log)), { gap: "build_failed" });
      job.state = "attesting"; const summary = readJson(path.join(cache, `ud-summary-${code}.json`)), test = judgeCodec(udFacts(summary));
      // the file the parser was trained from, hashed whether it was fetched or was already here, and held against the manifest's pin (a moved upstream is built anyway and the drift is recorded, never hidden: janus's own rule)
      let trained = fetched.find((f) => f.name === src.dataFile); if (!trained && src.where.local) { try { trained = { name: src.dataFile, sha256: sha256(fs.readFileSync(path.join(src.where.local, src.dataFile))) }; } catch { trained = null; } }
      const pin = priorJson("ud-codecs.json")?.codecs?.[code]?.source; if (pin?.file === src.dataFile && !src.dataHash) src.dataHash = pin.sha256;
      const receipt = { schema: RECEIPT_SCHEMA, code, treebank: dir, licence: src.giver.licence, licenceSource: "the treebank's README (License:), read by the codec hunt", source: { repo: src.where.remote?.repo ?? null, local: src.where.local ?? null, file: src.dataFile, sha256: trained?.sha256 ?? src.dataHash ?? null, fetched },
        pinMatches: src.dataHash && trained ? trained.sha256 === src.dataHash : null, drift: src.dataHash && trained && trained.sha256 !== src.dataHash ? { pinned: src.dataHash, fetched: trained.sha256 } : null,
        giver: { kind: "treebank", name: dir, licence: src.giver.licence }, standing: "candidate", attest: test, builder: path.basename(deps.builder ?? BUILDER), builtMs: Date.now() - t0, builtAt: new Date().toISOString(), by: "native/chat/codec-hunt.mjs",
        note: "built on this machine from the treebank's own files; not redistributed. The treebank's licence governs any use." };
      // THE KĀRAKAS ARE ATTUNED TO THE NEW CODEC (the owner, 2026-11-24): its marker-to-role table is learned from the parallel treebank, not declared; where there is none to learn from that is a typed gap, never a stop
      if (deps.attune !== false) { job.state = "attuning"; try { const at = await (deps.attuneCodec ?? attuneCodec)({ code, name: hunt.language.name }, { cache, ...(deps.attuneDeps ?? {}) }); receipt.attune = at.ok ? { markers: Object.keys(at.attune.markers).length, nullThreshold: at.attune.nullThreshold, evaluation: at.attune.evaluation, file: path.basename(at.file) } : { gap: at.gap, why: at.why }; } catch (e) { receipt.attune = { gap: "attune_failed", why: tail(e.message, 300) }; } }
      fs.writeFileSync(receiptOf(code, cache), JSON.stringify(receipt, null, 1) + "\n");
      job.state = "done"; job.receipt = { standing: test.standing, loss: test.roundTrip?.loss ?? null, builtMs: receipt.builtMs }; return receipt;
    } catch (e) { job.state = "failed"; job.gap = e.gap ?? "failed"; job.error = tail(e.message, 400); return { gap: job.gap, why: job.error }; }
    finally { fs.rmSync(lock, { force: true }); }
  })();
  JOBS.set(code, job);
  return { started: true, job };
}
