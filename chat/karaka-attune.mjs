// karaka-attune.mjs — ATTUNE THE KĀRAKAS TO WHATEVER A CODEC IS ABOUT (the owner, 2026-11-24: "we need the system to be able to auto merge the karakas to whatever the codec is about ... we have the ability for this all to work with
// image detection, watching things emerge organically. that means there is a codec it could learn").
//
// THE GAP. karaka-map.mjs is a DECLARED table ("declared, not measured ... a hypothesis, falsifiable") keyed by UD relations and by a few marker words, shaped by English. For another language's codec the core roles come out (RoleConfig@1, build-role-config.mjs
// learns subject and object mechanically) but the OBLIQUE ones do not: Spanish "en Madrid" is an undetermined participant, "a Jonathan" is a link to the noun and not a recipient, French "à Séville" the same. Nobody should write that table per language.
//
// THE LEARNER (nothing authored about the language). A codec's markers (the adposition or case that relates an argument to its verb) and the kārakas are two representations of one thing, and they co-occur wherever the same message exists in two codecs. The
// owner's codec test asks for exactly this: two representations of the same information. Given PARALLEL data (the same sentences, here Universal Dependencies' PUD: 1,000 sentences in English, Spanish, French, Italian, Portuguese, ... with equal parallel ids)
// and the English reader's roles as the giver (its declared map separates "with", "to", "from", "in", "because of", "of": the part of the map that works), each pair holds a SET of markers (the new language's side) and a SET of roles (English's side).
// `associate` is the whole learner and knows nothing of language: it counts which marker goes with which role across the pairs and admits an association only when its lift beats the lift the SAME counts give when the role sets are shuffled across the
// sentences (200 draws, the (1 - alpha) quantile of the MAX over every marker and role tried, as build-role-config.mjs does: the threshold already pays for the number of things tried), on the difference in how often the role is present when the marker is and when it is not. What emerges is the language's own marker-to-kāraka table, with its
// evidence; nothing in it was typed. Any codec with an aligned giver can use `associate` unchanged (a caption's roles against an image's regions, a prose clause against a code call): only `markersOf` and `rolesOf` are the codec's.
//
// WHERE IT IS USED. The learned table does not touch the canonical reader (karaka-total.mjs and reading.js are hashed reading files): `applyAttune` is a pass over a codec's rows that gives an undetermined verb dependent the role its marker carries, with
// `karakaVia` saying so; the voices (voice.mjs) read through it, and the codec hunt (codec-hunt.mjs) runs it after a build. The table is written beside the codec, with its giver, files and hashes, as `karaka-<code>.json`.
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { codecCache } from "../../Zenodotus/native/adapters/text/grammar-ud.js";

export const SCHEMA = "KarakaAttune@1";
export const DIALS = Object.freeze({
  minVolume: { value: 8, why: "a marker is admitted only if it was met with the role in at least eight parallel pairs: 1,000 pairs hold few rare markers, and the shuffled null, not this floor, is what admits an association" },
  nullDraws: { value: 200, why: "as build-role-config.mjs: 200 shuffles of which role set goes with which sentence" },
  alpha: { value: 0.05, why: "the (1 - alpha) quantile of the MAX lift over every marker-role pair a draw tries (build-role-config's rule), so the threshold pays for trying them all" },
  seed: { value: 1, why: "the shuffle is reproducible" },
});
/** the roles an adposition carries (the core roles kartṛ and karman are learned by RoleConfig@1, not here); sambandha (a relation, not a kāraka: "of") is kept so a marker like "de" is not forced onto a role it does not carry */
export const OBLIQUE = Object.freeze(["karaṇa", "sampradāna", "apādāna", "adhikaraṇa", "kāla", "hetu", "prayojana", "sambandha"]);
const OBL_SET = new Set(OBLIQUE);

const fold = (x) => { let o = ""; for (const ch of String(x ?? "").normalize("NFD")) { const c = ch.codePointAt(0); if (c < 0x300 || c > 0x36f) o += ch; } return o.toLowerCase(); };
const rng = (seed) => { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
const sha256 = (file) => crypto.createHash("sha256").update(fs.readFileSync(file)).digest("hex");

/** associate(pairs: [{ markers: Set|[], roles: Set|[] }], dials) -> { threshold, pairs, admitted: { marker: { role: { n, nm, nr, p, lift } } }, tried }: the learner. Knows nothing of language or codec. */
export function associate(pairs, dials = {}) {
  const d = { minVolume: DIALS.minVolume.value, nullDraws: DIALS.nullDraws.value, alpha: DIALS.alpha.value, seed: DIALS.seed.value, ...dials }, T = pairs.length;
  const M = pairs.map((p) => [...new Set(p.markers)]), R = pairs.map((p) => [...new Set(p.roles)]);
  const count = (roles) => {
    const nm = new Map(), nr = new Map(), nmr = new Map();
    for (let i = 0; i < T; i++) { for (const m of M[i]) { nm.set(m, (nm.get(m) ?? 0) + 1); for (const r of roles[i]) { const k = `${m}\u0000${r}`; nmr.set(k, (nmr.get(k) ?? 0) + 1); } } for (const r of roles[i]) nr.set(r, (nr.get(r) ?? 0) + 1); }
    // the statistic is the DIFFERENCE in how often the role is there when the marker is and when it is not: unlike lift it can clear the bar for a role as common as "locus" (lift cannot exceed 1 over the role's own frequency), and it is zero for a marker that tells nothing
    const cands = []; for (const [k, n] of nmr) { if (n < d.minVolume) continue; const [m, r] = k.split("\u0000"), a = nm.get(m), b = nr.get(r), pm = n / a, rest = T - a, pn = rest > 0 ? (b - n) / rest : 0; cands.push({ m, r, n, nm: a, nr: b, p: pm, lift: pm / (b / T), delta: pm - pn }); }
    return cands;
  };
  const real = count(R), rand = rng(d.seed), maxima = [];
  for (let k = 0; k < d.nullDraws; k++) { const idx = R.map((_, i) => i); for (let i = idx.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [idx[i], idx[j]] = [idx[j], idx[i]]; } maxima.push(Math.max(0, ...count(idx.map((i) => R[i])).map((c) => c.delta))); }
  maxima.sort((a, b) => a - b); const threshold = maxima[Math.min(maxima.length - 1, Math.ceil((1 - d.alpha) * maxima.length) - 1)] ?? 0;
  const admitted = {}; for (const c of real) if (c.delta > threshold) (admitted[c.m] ??= {})[c.r] = { n: c.n, nm: c.nm, nr: c.nr, p: +c.p.toFixed(3), delta: +c.delta.toFixed(3), lift: +c.lift.toFixed(2) };
  return { threshold: +threshold.toFixed(3), pairs: T, tried: real.length, admitted, dials: d };
}

/** the role a marker carries, by the learned table: the admitted role the marker most often goes with (ties broken by lift), or null */
export function roleOfMarker(attune, marker) {
  const row = attune?.markers?.[marker] ?? attune?.admitted?.[marker]; if (!row) return null;
  const best = Object.entries(row).sort((a, b) => (b[1].delta ?? 0) - (a[1].delta ?? 0) || b[1].p - a[1].p)[0]; return best ? { role: best[0], ...best[1] } : null;
}

// ---- the codec's own side (the only part that is about UD rows) ----------------------------------------------------------------------------------------------------------------------------------------------------------
/** the argument rows of a parse and the marker each carries: a dependent with an adposition child attached as `case` ("en" in "en Madrid"), the adposition's lemma folded; a case-marked word with no adposition carries `case:<Case>` */
export function argumentsOf(rows) {
  const out = [], by = new Map(); for (const r of rows ?? []) { if (!by.has(r.head)) by.set(r.head, []); by.get(r.head).push(r); }
  for (const r of rows ?? []) {
    if (r.upos === "PUNCT" || r.upos === "ADP") continue;
    const adp = (by.get(r.id) ?? []).filter((c) => c.deprel === "case" && c.upos === "ADP").sort((a, b) => a.id - b.id)[0];
    const feats = String(r.feats ?? "").split("|"), caseF = feats.find((f) => f.startsWith("Case=")), marker = adp ? fold(adp.lemma ?? adp.form) : caseF && !/^(Nom|Acc)$/.test(caseF.slice(5)) ? `case:${caseF.slice(5)}` : null;   // regex-ok: a UD feature value, not language
    if (marker) out.push({ id: r.id, marker, role: r.panini ?? null, deprel: r.deprel, head: r.head });
  }
  return out;
}
/** parallel sentences of a PUD file: Map(parallel id -> text) */
export function readParallel(file) {
  const out = new Map(); let id = null;
  for (const line of fs.readFileSync(file, "utf8").split("\n")) { if (line.startsWith("# parallel_id = ")) id = line.slice(16).trim(); else if (line.startsWith("# sent_id = ") && !id) id = line.slice(12).trim(); else if (line.startsWith("# text = ") && id) { out.set(id, line.slice(9)); id = null; } }
  return out;
}

/** learnAttune({ code, foreignFile, englishFile, foreignRowsOf, englishRowsOf, dials }) -> KarakaAttune@1: pairs the two files by parallel id, reads each side with the READER'S OWN parser (so what is learned is relative to what the reader does at runtime),
 *  learns on the even pairs and scores on the odd (held out), then learns on all of them for the table it keeps. */
export function learnAttune({ code, foreignFile, englishFile, foreignRowsOf, englishRowsOf, dials = {}, now = () => new Date() }) {
  const fo = readParallel(foreignFile), en = readParallel(englishFile), ids = [...fo.keys()].filter((i) => en.has(i)).sort(), data = [];
  for (const id of ids) {
    const frows = foreignRowsOf(fo.get(id)) ?? [], erows = englishRowsOf(en.get(id)) ?? [], fargs = argumentsOf(frows), eargs = argumentsOf(erows).filter((a) => OBL_SET.has(a.role));
    data.push({ id, markers: new Set(fargs.map((a) => a.marker)), roles: new Set(eargs.map((a) => a.role)), fargs });
  }
  const train = data.filter((_, i) => i % 2 === 0), test = data.filter((_, i) => i % 2 === 1), model = associate(train, dials), rand = rng(7);
  // held out: for each argument whose marker the model knows, the predicted role against the roles English has in that sentence; the reader's declared label is the baseline; the chance is the same score with the English role sets shuffled across the test sentences
  const score = (label) => { let covered = 0, right = 0; const sets = label.sets ?? test.map((t) => t.roles); for (let i = 0; i < test.length; i++) for (const a of test[i].fargs) { const role = label.of(a); if (!role) continue; covered++; if (sets[i].has(role)) right++; } return { covered, right, precision: covered ? +(right / covered).toFixed(3) : null }; };
  const attuned = { of: (a) => roleOfMarker(model, a.marker)?.role ?? null }, declared = { of: (a) => (OBL_SET.has(a.role) ? a.role : null) };
  const perm = () => { const idx = test.map((_, i) => i); for (let i = idx.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [idx[i], idx[j]] = [idx[j], idx[i]]; } return idx.map((i) => test[i].roles); };
  const chance = (label) => { const ps = []; for (let k = 0; k < 200; k++) { const s = score({ ...label, sets: perm() }); if (s.precision != null) ps.push(s.precision); } return ps.length ? +(ps.reduce((a, b) => a + b, 0) / ps.length).toFixed(3) : null; };
  const evaluation = { heldOut: test.length, trainedOn: train.length, attuned: { ...score(attuned), chance: chance(attuned) }, declared: { ...score(declared), chance: chance(declared) }, arguments: test.reduce((a, t) => a + t.fargs.length, 0),
    undeterminedBefore: test.reduce((a, t) => a + t.fargs.filter((x) => !OBL_SET.has(x.role)).length, 0), note: "a hit is a role the sentence's English side also holds (a sentence-level check, not a gold alignment)" };
  const final = associate(data, dials);
  return { schema: SCHEMA, language: code, standing: "candidate", builtAt: now().toISOString(), by: "native/chat/karaka-attune.mjs",
    giver: { kind: "parallel-treebank-and-declared-map", english: { file: path.basename(englishFile), sha256: sha256(englishFile) }, foreign: { file: path.basename(foreignFile), sha256: sha256(foreignFile) }, pairs: data.length, map: "native/adapters/text/karaka-map.mjs (the English reader's roles for \"with\", \"to\", \"from\", \"in\", \"because of\", \"of\")" },
    dials: Object.fromEntries(Object.entries(final.dials).map(([k, v]) => [k, v])), nullThreshold: final.threshold, tried: final.tried, markers: final.admitted, evaluation };
}

/** applyAttune(rows, attune) -> rows: a verb dependent the reader left an undetermined participant (`kāraka`) takes the role its marker carries in the learned table, and says so in `karakaVia`; every other row is untouched */
export function applyAttune(rows, attune) {
  if (!attune?.markers || !Array.isArray(rows)) return rows;
  const args = new Map(argumentsOf(rows).map((a) => [a.id, a]));
  return rows.map((r) => { const a = args.get(r.id); if (!a || r.panini !== "kāraka" || !(String(r.deprel).startsWith("obl") || r.deprel === "iobj")) return r; const hit = roleOfMarker(attune, a.marker); return hit ? { ...r, panini: hit.role, karakaVia: `attuned: “${a.marker}” goes with ${hit.role} in ${Math.round(hit.p * 100)}% of ${hit.nm} parallel pairs (${Math.round(hit.delta * 100)} points more often than without it)`, karakaAttuned: true } : r; });
}
export const attuneFile = (code, cache = codecCache()) => path.join(cache, `karaka-${code}.json`);
export const loadAttune = (code, cache = codecCache()) => { try { const j = JSON.parse(fs.readFileSync(attuneFile(code, cache), "utf8")); return j.schema === SCHEMA ? j : null; } catch { return null; } };
export const saveAttune = (attune, cache = codecCache()) => { fs.mkdirSync(cache, { recursive: true }); fs.writeFileSync(attuneFile(attune.language, cache), JSON.stringify(attune, null, 1) + "\n"); return attuneFile(attune.language, cache); };
