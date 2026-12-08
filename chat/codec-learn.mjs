// codec-learn.mjs — LEARN A CODEC ON ANY TOPIC, by itself (the owner, 2026-11-24/25: "learn how the system [works] and learn codecs itself on any topic").
//
// codec-hunt.mjs finds a codec that exists (a parser, a grammar). This learns one that has to be MADE: wherever the world holds the same information in two representations, there is a codec between them, and the system can find
// the two sides, let the correspondence emerge, and test the round trip, with nothing about the topic typed. It is the owner's design, applied to a topic instead of a language (janus codecFor: a codec is COMPUTED from sources,
// each with a giver, scope, data hash and standing) and the owner's test for what counts as a codec (two representations of the same information; an encoder by a rule; a decoder back; a reason; a convention; and a round trip that
// can be CHECKED with its loss stated). What the emergence engine does for an image (it reads arrival indices, never surfaces: co-arrival against a displacement null) is what is done here for two streams of symbols.
//
//   FIND   `huntPairs(topic)`: aligned pairs, local first (a file the user names: two columns), then Wikidata, read-only: a topic that names a property (element symbol, IATA airport code, ISO 639 language code, ISO 4217 currency
//          code, ... thousands of identifier properties, each one an explicit code) is searched, its datatype read (a string or an external identifier), and the pairs (an item's English label, the identifier) are fetched, at most
//          `limit` of them. A topic with no such property is the typed gap `no_pairs`, not a guess; a topic that is not a codec at all ("metaphor", "money") is an analogy by the owner's test and says which criteria fail.
//   LEARN  two shapes. A LOOKUP codec (a name and its code: the pairs ARE the table): kept as an explicit encoder and decoder, its collisions and conflicts counted, and what EMERGES between the two sides measured against
//          a shuffled-pairing null (is the code a subsequence of the name? does it begin with the name's first letter? is it a fixed length from a closed alphabet?). A COMPOSITIONAL codec (a string and the string it encodes to,
//          unit by unit: Morse, a spelling alphabet, a cipher): the units of each side are the characters or the whitespace-separated tokens, the two streams are bound by arrival index when they arrive one-to-one in order (the
//          binding organ's own alignment), and where they do not, by the null-controlled association of karaka-attune.mjs `associate`.
//   TEST   the round trip on pairs the table was not built from (encode, decode, compare: exact rate, character error, what could not be encoded), against a null (the same score with the encoded sides shuffled), then judgeCodec.
//          Admitted as a codec only when the round trip beats the null and its loss is stated; otherwise "loose", or the typed gap. Where an independent giver exists (ICU's language names, the element table of janus's
//          chem prior) the learned table is checked against it, never fitted to it.
//   KEEP   `keepLearned`: the learned table is a SOURCE (CodecSources@1's shape: giver, scope, hash, standing candidate), written into the codec cache on the user's yes (or where the flag CODEC_FETCH is "licence").
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { associate } from "./karaka-attune.mjs";
import { judgeCodec, CODEC_TEST } from "./codec-hunt.mjs";
import { codecCache } from "../../Zenodotus/native/adapters/text/grammar-ud.js";

export const SCHEMA = "CodecLearn@1", SOURCE_SCHEMA = "CodecSources@1";
export const DIALS = Object.freeze({
  limit: { value: 500, why: "five hundred pairs per topic from one read-only query: enough for a null to speak and small enough to read in a second; a topic that needs more is a download and waits for a yes" },
  nullDraws: { value: 200, why: "as build-role-config.mjs and karaka-attune.mjs: 200 shuffles" },
  alpha: { value: 0.05, why: "the (1 - alpha) quantile of the shuffled statistic, the repo's rule for every null" },
  seed: { value: 1, why: "the shuffle is reproducible" },
  aligned: { value: 0.9, why: "two streams are bound by arrival index when at least nine in ten pairs hold the same number of units on both sides: a declared reading of 'arrive one-to-one in order', not a fitted number" },
  listed: { value: 5, why: "five candidate properties for a topic: a choice a person can read" },
});
const sha = (x) => crypto.createHash("sha256").update(typeof x === "string" ? x : JSON.stringify(x)).digest("hex");
const rng = (seed) => { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
const shuffled = (arr, rand) => { const a = [...arr]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const isLetter = (c) => c.toLowerCase() !== c.toUpperCase(), isDigit = (c) => c >= "0" && c <= "9";
/** Levenshtein distance over arrays of units */
const edit = (a, b) => { const m = a.length, n = b.length; if (!m) return n; if (!n) return m; let prev = Array.from({ length: n + 1 }, (_, j) => j); for (let i = 1; i <= m; i++) { const cur = [i]; for (let j = 1; j <= n; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); prev = cur; } return prev[n]; };

// ---- FIND ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------
const WD = "https://www.wikidata.org/w/api.php", SPARQL = "https://query.wikidata.org/sparql";
// a polite client: one request at a time, a short pause between them, and a Retry-After honoured once (Wikidata answers 429 to a client that asks too fast); a second 429 is the typed gap `rate_limited`
const pause = (ms) => new Promise((r) => setTimeout(r, ms));
const defaultGet = async (url, accept = "application/json", tries = 1) => { await pause(300); const r = await fetch(url, { headers: { "user-agent": "khora-chat", accept }, signal: AbortSignal.timeout(30000) }); if (r.status === 429 && tries > 0) { await pause(Math.min(60, Number(r.headers.get("retry-after")) || 15) * 1000); return defaultGet(url, accept, tries - 1); } if (!r.ok) throw new Error(`HTTP ${r.status} from ${new URL(url).host}`); return r.json(); };
/** pairs from a local file the user names: a TSV or CSV of two columns, or a JSON array of [a, b] / { a, b }, or a JSON object of a -> b */
export function readPairsFile(file) {
  const text = fs.readFileSync(file, "utf8"); let out = [];
  if (file.endsWith(".json")) { const j = JSON.parse(text); out = Array.isArray(j) ? j.map((x) => (Array.isArray(x) ? { a: String(x[0]), b: String(x[1]) } : { a: String(x.a), b: String(x.b) })) : Object.entries(j).map(([a, b]) => ({ a, b: String(b) })); }
  else for (const line of text.split("\n")) { const cells = line.includes("\t") ? line.split("\t") : line.split(","); if (cells.length >= 2 && cells[0].trim() && cells[1].trim()) out.push({ a: cells[0].trim(), b: cells[1].trim() }); }
  return out;
}
/** huntPairs(topic, deps) -> { status: "found" | "gap", topic, source, pairs, trail } (read-only). deps: get(url, accept), limit, file */
export async function huntPairs(topic, deps = {}) {
  const trail = [], get = deps.get ?? defaultGet, limit = deps.limit ?? DIALS.limit.value;
  if (deps.file) { const pairs = readPairsFile(deps.file); trail.push({ step: "file", file: deps.file, pairs: pairs.length }); return { status: pairs.length ? "found" : "gap", gap: pairs.length ? undefined : "no_pairs", topic, source: { kind: "file", name: path.basename(deps.file), licence: "the user's own file", url: null }, pairs, trail }; }
  // the topic as worded, then with each word dropped in turn ("ISO 639-1 language code" finds nothing, "ISO 639-1 code" finds P218): the properties found are ranked by how many of the topic's words their label holds, then by the search's own rank
  const tw = topic.toLowerCase().split(" ").filter(Boolean), queries = [topic, ...(tw.length > 1 ? tw.map((_, i) => tw.filter((__, j) => j !== i).join(" ")) : [])], byId = new Map();
  try { for (const q of queries) { const found = await get(`${WD}?action=wbsearchentities&search=${encodeURIComponent(q)}&language=en&uselang=en&type=property&limit=${DIALS.listed.value + 3}&format=json`); (found.search ?? []).forEach((x, rank) => { if (!byId.has(x.id)) byId.set(x.id, { id: x.id, label: x.label ?? "", description: x.description ?? "", datatype: x.datatype, rank }); }); } }
  catch (e) { const rl = String(e.message).includes("429"); trail.push({ step: "wikidata", gap: rl ? "rate_limited" : "search_failed", detail: String(e.message) }); return { status: "gap", gap: rl ? "rate_limited" : "source_unreachable", why: rl ? "Wikidata asked me to slow down and still did while I waited: try again in a minute" : `Wikidata did not answer (${e.message})`, topic, pairs: [], trail }; }
  const overlap = (c) => { const lw = c.label.toLowerCase().split(" "); return tw.filter((w) => lw.includes(w)).length / tw.length; };
  const cands = [...byId.values()].sort((a, b) => overlap(b) - overlap(a) || a.rank - b.rank), usable = cands.filter((c) => ["string", "external-id"].includes(c.datatype) && overlap(c) > 0).slice(0, DIALS.listed.value);
  trail.push({ step: "wikidata", searched: queries, candidates: cands.slice(0, 8).map((c) => `${c.id} ${c.label} (${c.datatype}, overlap ${overlap(c).toFixed(2)})`) });
  if (!usable.length) return { status: "gap", gap: "no_pairs", why: `no Wikidata property named like “${topic}” holds a string or an identifier: nothing to pair`, topic, candidates: cands, pairs: [], trail };
  const chosen = usable[0], q = `SELECT ?label ?value WHERE { ?item wdt:${chosen.id} ?value . ?item rdfs:label ?label . FILTER(LANG(?label) = "en") } LIMIT ${limit}`;
  let rows; try { rows = (await get(`${SPARQL}?format=json&query=${encodeURIComponent(q)}`, "application/sparql-results+json"))?.results?.bindings ?? []; } catch (e) { const rl = String(e.message).includes("429"); trail.push({ step: "sparql", gap: rl ? "rate_limited" : "query_failed", detail: String(e.message) }); return { status: "gap", gap: rl ? "rate_limited" : "source_unreachable", why: rl ? "Wikidata asked me to slow down and still did while I waited: try again in a minute" : `the Wikidata query did not answer (${e.message})`, topic, candidates: usable, pairs: [], trail }; }
  const seen = new Set(), pairs = []; for (const r of rows) { const a = r.label?.value, b = r.value?.value; if (!a || !b || a.length > 80 || b.length > 80) continue; const k = `${a}\u0000${b}`; if (seen.has(k)) continue; seen.add(k); pairs.push({ a, b }); }
  trail.push({ step: "sparql", property: chosen.id, rows: rows.length, pairs: pairs.length });
  return { status: pairs.length ? "found" : "gap", gap: pairs.length ? undefined : "no_pairs", topic, source: { kind: "wikidata-property", property: chosen.id, name: chosen.label, description: chosen.description, licence: "CC0 (Wikidata)", url: `https://www.wikidata.org/wiki/Property:${chosen.id}`, limit }, candidates: usable, pairs, trail };
}

// ---- LEARN: what emerges between the two sides of a lookup codec ------------------------------------------------------------------------------------------------------------------------------------------------
const letters = (s) => [...String(s).toLowerCase()].filter(isLetter);
const FEATURES = {
  subsequence: (a, b) => { const A = letters(a); let i = 0; for (const c of letters(b)) { while (i < A.length && A[i] !== c) i++; if (i === A.length) return false; i++; } return letters(b).length > 0; },
  firstLetter: (a, b) => letters(a)[0] !== undefined && letters(a)[0] === letters(b)[0],
  prefix: (a, b) => letters(a).slice(0, letters(b).length).join("") === letters(b).join("") && letters(b).length > 0,
  initials: (a, b) => { const w = String(a).split(" ").filter(Boolean).map((x) => letters(x)[0]).join(""); return w.length > 1 && w === letters(b).join(""); },
};
/** structureOf(pairs) -> { features: { name: { observed, nullMean, nullQuantile, admitted } }, format }: each regularity between the two sides against the same rate under shuffled pairing (200 draws, the (1 - alpha) quantile); and the code's own format */
export function structureOf(pairs, dials = {}) {
  const d = { nullDraws: DIALS.nullDraws.value, alpha: DIALS.alpha.value, seed: DIALS.seed.value, ...dials }, rand = rng(d.seed), T = pairs.length, out = {};
  if (T < 8) return { features: {}, format: formatOf(pairs), note: "too few pairs for a null to speak" };
  for (const [name, f] of Object.entries(FEATURES)) {
    const rate = (bs) => { let n = 0; for (let i = 0; i < T; i++) if (f(pairs[i].a, bs[i])) n++; return n / T; };
    const observed = rate(pairs.map((p) => p.b)), nulls = []; for (let k = 0; k < d.nullDraws; k++) nulls.push(rate(shuffled(pairs.map((p) => p.b), rand))); nulls.sort((x, y) => x - y);
    const q = nulls[Math.min(nulls.length - 1, Math.ceil((1 - d.alpha) * nulls.length) - 1)], mean = nulls.reduce((x, y) => x + y, 0) / nulls.length;
    out[name] = { observed: +observed.toFixed(3), nullMean: +mean.toFixed(3), nullQuantile: +q.toFixed(3), admitted: observed > q };
  }
  return { features: out, format: formatOf(pairs) };
}
/** the code's own format: its lengths, and the classes of characters it uses (upper-case letters, lower-case letters, digits, other) */
export function formatOf(pairs) {
  const bs = pairs.map((p) => String(p.b)), len = bs.map((b) => [...b].length), counts = new Map(); for (const l of len) counts.set(l, (counts.get(l) ?? 0) + 1);
  const [modal, n] = [...counts.entries()].sort((x, y) => y[1] - x[1])[0] ?? [0, 0], cls = new Set();
  for (const b of bs) for (const c of b) cls.add(isDigit(c) ? "digit" : isLetter(c) ? (c === c.toUpperCase() ? "upper" : "lower") : "other");
  return { count: bs.length, minLength: Math.min(...len), maxLength: Math.max(...len), modalLength: modal, modalShare: bs.length ? +(n / bs.length).toFixed(3) : 0, fixedLength: bs.length ? n / bs.length >= 0.95 : false, classes: [...cls].sort() };
}
/** learnLookup(pairs) -> the explicit table and its checked round trip. The pairs ARE the table; what is tested is that it is a code: encoding then decoding gives the name back (collisions: two names with one code; conflicts: one name with two), and held out by every other pair the structure the code shows is the part that generalises. */
export function learnLookup(pairs) {
  const enc = new Map(), dec = new Map(); let conflicts = 0;
  for (const { a, b } of pairs) { const k = a.toLowerCase(); if (enc.has(k) && enc.get(k) !== b) { conflicts++; continue; } enc.set(k, b); if (!dec.has(b)) dec.set(b, new Set()); dec.get(b).add(k); }
  let collisions = 0, exact = 0; for (const [k, b] of enc) { const back = dec.get(b); if (back.size > 1) collisions++; if (back.size === 1 && back.has(k)) exact++; }
  return { shape: "lookup", items: enc.size, encoder: [...enc.entries()], conflicts, collisions, roundTrip: { checked: true, loss: { items: enc.size, exactRoundTrip: +(exact / Math.max(1, enc.size)).toFixed(3), collisions, conflicts, scope: "the items held: a table of facts has no rule beyond what its structure shows" } } };
}

// ---- LEARN: a compositional codec -----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------
const unitsOf = (s, mode) => (mode === "tokens" ? String(s).split(" ").filter(Boolean) : [...String(s)]);
/** learnCompositional(pairs, { aMode, bMode }) -> { shape: "compositional", alignment, table, roundTrip }: bound by arrival index where the streams arrive one-to-one in order, by null-controlled association where they do not; scored on the odd pairs after learning on the even */
export function learnCompositional(pairs, { aMode = "chars", bMode = "tokens", dials = {} } = {}) {
  const d = { aligned: DIALS.aligned.value, nullDraws: DIALS.nullDraws.value, seed: DIALS.seed.value, ...dials }, train = pairs.filter((_, i) => i % 2 === 0), test = pairs.filter((_, i) => i % 2 === 1);
  const A = (s) => unitsOf(s, aMode), B = (s) => unitsOf(s, bMode), oneToOne = train.filter((p) => A(p.a).length === B(p.b).length).length / Math.max(1, train.length);
  const learn = (set) => {
    const votes = new Map(); let alignment;
    if (oneToOne >= d.aligned) { alignment = "arrival-index"; for (const p of set) { const a = A(p.a), b = B(p.b); if (a.length !== b.length) continue; for (let i = 0; i < a.length; i++) { if (!votes.has(a[i])) votes.set(a[i], new Map()); votes.get(a[i]).set(b[i], (votes.get(a[i]).get(b[i]) ?? 0) + 1); } } }
    else { alignment = "association"; const m = associate(set.map((p) => ({ markers: A(p.a), roles: B(p.b) })), { minVolume: 3, nullDraws: d.nullDraws, seed: d.seed }); for (const [a, rs] of Object.entries(m.admitted)) { votes.set(a, new Map(Object.entries(rs).map(([b, s]) => [b, s.n]))); } }
    const table = new Map(); let agree = 0, total = 0;
    for (const [a, vs] of votes) { const best = [...vs.entries()].sort((x, y) => y[1] - x[1])[0]; table.set(a, best[0]); for (const [, n] of vs) total += n; agree += best[1]; }
    return { table, alignment, consistency: total ? +(agree / total).toFixed(3) : 0 };
  };
  const model = learn(train), enc = (s) => { const out = []; let unseen = 0; for (const u of A(s)) { if (model.table.has(u)) out.push(model.table.get(u)); else unseen++; } return { out, unseen }; };
  const inv = new Map(); for (const [a, b] of model.table) { if (!inv.has(b)) inv.set(b, []); inv.get(b).push(a); }
  const dec = (bs) => { const out = []; for (const u of bs) { const c = inv.get(u); out.push(c && c.length === 1 ? c[0] : null); } return out; };
  const joinB = (u) => (bMode === "tokens" ? u.join(" ") : u.join("")), joinA = (u) => u.join("");
  const score = (bsOf) => { let n = 0, encExact = 0, decExact = 0, cer = 0, cerDen = 0, unseen = 0, undecodable = 0; for (let i = 0; i < test.length; i++) { const e = enc(test[i].a); if (e.unseen) { unseen++; continue; } n++; const want = B(bsOf(i)); if (joinB(e.out) === joinB(want)) encExact++; cer += edit(e.out, want); cerDen += want.length; const back = dec(B(bsOf(i))); if (back.includes(null)) undecodable++; else if (joinA(back) === joinA(A(test[i].a))) decExact++; } return { scored: n, encodeExact: n ? +(encExact / n).toFixed(3) : null, decodeExact: n ? +(decExact / n).toFixed(3) : null, unitErrorRate: cerDen ? +(cer / cerDen).toFixed(3) : null, unseen, undecodable }; };
  // the null moves EVERY encoded side to another pair (a cyclic shift by a non-zero offset): a random shuffle leaves some pairs in place, and a pair left in place is a true match that would leak into the null
  const real = score((i) => test[i].b), nulls = []; for (let k = 1; k < Math.min(test.length, 51); k++) { const s = score((i) => test[(i + k) % test.length].b); if (s.encodeExact != null) nulls.push(s.encodeExact); }
  const nullQ = nulls.length ? Math.max(...nulls) : 0;
  return { shape: "compositional", alignment: model.alignment, oneToOne: +oneToOne.toFixed(3), aMode, bMode, units: model.table.size, consistency: model.consistency, table: [...model.table.entries()], roundTrip: { checked: real.scored > 0, heldOut: test.length, ...real, nullBest: +nullQ.toFixed(3), beatsNull: real.encodeExact != null && real.encodeExact > nullQ, loss: { encodeExact: real.encodeExact, decodeExact: real.decodeExact, unitErrorRate: real.unitErrorRate, unseen: real.unseen } } };
}

// ---- the whole loop ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------
/** learnCodec({ topic, pairs?, shape?, giver? }, deps) -> CodecLearn@1: hunt (unless pairs are handed in), learn, test, judge. `shape` "lookup" (default for a Wikidata identifier) or "compositional". `giver`: { name, check(pair) -> true | false | null } an independent source the table is CHECKED against, never fitted to. */
export async function learnCodec({ topic, pairs = null, shape = null, giver = null, file = null } = {}, deps = {}) {
  const hunt = pairs ? { status: "found", topic, pairs, source: { kind: "handed-in", name: "pairs given", licence: null }, trail: [] } : await huntPairs(topic, { ...deps, file });
  if (hunt.status !== "found") return { schema: SCHEMA, topic, status: "gap", gap: hunt.gap, why: hunt.why ?? "no aligned pairs for the topic", test: judgeCodec({ pair: false }), hunt, trail: hunt.trail };
  const use = shape ?? (hunt.source.kind === "wikidata-property" ? "lookup" : "compositional"), learned = use === "lookup" ? learnLookup(hunt.pairs) : learnCompositional(hunt.pairs, deps.compositional);
  const structure = use === "lookup" ? structureOf(hunt.pairs) : null;
  let check = null; if (giver) { let agree = 0, seen = 0; for (const p of hunt.pairs) { const r = giver.check(p); if (r == null) continue; seen++; if (r) agree++; } check = { giver: giver.name, compared: seen, agree, rate: seen ? +(agree / seen).toFixed(3) : null }; }
  // a lookup table is an explicit encoder and decoder whatever its collisions (they are the LOSS the codec test asks to be stated); a compositional codec is explicit only if its round trip beats the null
  const rt = learned.roundTrip, ok = use === "lookup" ? rt.loss.items > 0 : rt.beatsNull;
  const facts = { pair: true, encoder: ok || use === "lookup", decoder: ok || use === "lookup", reason: hunt.source.description || "identification: one representation stands for the other", convention: hunt.source.kind === "wikidata-property" ? `Wikidata property ${hunt.source.property} (${hunt.source.name})` : "the aligned pairs given", explicit: ok, roundTrip: rt };
  const test = judgeCodec(facts);
  return { schema: SCHEMA, topic, status: "learned", shape: use, source: hunt.source, pairs: hunt.pairs.length, dataHash: sha(hunt.pairs), learned: { ...learned, encoder: undefined, table: undefined }, table: use === "lookup" ? learned.encoder : learned.table, structure, check, test, trail: hunt.trail };
}

// ---- KEEP: the learned codec as a source ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------
const slug = (s) => String(s).toLowerCase().split("").map((c) => (isLetter(c) || isDigit(c) ? c : "-")).join("").split("-").filter(Boolean).join("-");
/** sourceOf(learned) -> a CodecSources@1 source: a named giver, a scope, a data hash and a standing (candidate: learned from a corpus is a nomination, never given), with the table itself */
export function sourceOf(l) {
  return { schema: SOURCE_SCHEMA, id: `learned-${slug(l.topic)}`, material: "notation", language: slug(l.topic), variety: l.shape, period: null, giver: { kind: l.source.kind === "wikidata-property" ? "identifier-property" : "aligned-pairs", name: l.source.property ? `${l.source.property} ${l.source.name}` : l.source.name, licence: l.source.licence, url: l.source.url ?? null },
    standing: "candidate", standingBasis: "learned from aligned pairs by the system itself: a nomination, never given", dataHash: l.dataHash, dataFile: null, learnedBy: "native/chat/codec-learn.mjs", builtAt: new Date().toISOString(), codecTest: { standing: l.test.standing, why: l.test.why, roundTrip: l.test.roundTrip }, structure: l.structure, check: l.check, shape: l.shape, units: l.shape === "compositional" ? { aMode: l.learned?.aMode, bMode: l.learned?.bMode, alignment: l.learned?.alignment } : undefined, table: l.table };
}
export const sourceFile = (id, cache = codecCache()) => path.join(cache, `codec-source-${id}.json`);
export function keepLearned(l, cache = codecCache()) { const s = sourceOf(l); fs.mkdirSync(cache, { recursive: true }); fs.writeFileSync(sourceFile(s.id, cache), JSON.stringify(s, null, 1) + "\n"); return { id: s.id, file: sourceFile(s.id, cache) }; }
export function listLearned(cache = codecCache()) { try { return fs.readdirSync(cache).filter((f) => f.startsWith("codec-source-") && f.endsWith(".json")).map((f) => { try { const j = JSON.parse(fs.readFileSync(path.join(cache, f), "utf8")); return { id: j.id, shape: j.shape, standing: j.codecTest?.standing, entries: j.table?.length ?? 0 }; } catch { return null; } }).filter(Boolean); } catch { return []; } }
/** encode and decode with a kept learned codec (a lookup: by name; compositional: by unit) */
export function useLearned(source, text, direction = "encode") {
  const m = new Map(source.shape === "lookup" ? source.table.map(([a, b]) => [direction === "encode" ? a : b, direction === "encode" ? b : a]) : source.table.map(([a, b]) => [direction === "encode" ? a : b, direction === "encode" ? b : a]));
  if (source.shape === "lookup") return m.get(direction === "encode" ? String(text).toLowerCase() : String(text)) ?? null;
  const out = []; for (const u of unitsOf(text, direction === "encode" ? "chars" : "tokens")) { if (!m.has(u)) return null; out.push(m.get(u)); } return direction === "encode" ? out.join(" ") : out.join("");
}
export { CODEC_TEST };
