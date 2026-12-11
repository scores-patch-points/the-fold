// native/chat/corpus.mjs — WHAT THE INGESTED CORPUS HOLDS ABOUT SOMETHING, quoted from its own bytes.
//
// Zenodotus is read ahead of time (scripts/read-corpus.mjs) into pharos stores: for every document the canonical reader admitted, one `activation` entry saying which beings stand in it and
// WHERE, as byte spans into the document's own file. No text is stored there. This is the read side of that, the same recall scripts/recall-corpus.mjs does: a name is looked up among the
// referents, the spans are opened in the corpus file, and the passage around each is quoted with its document and byte address. It answers nothing: it shows where the corpus speaks, in its words.
//
// READ ONLY. The stores are being written while this reads them, so they are opened with `frame: false` (pharos writes nothing) and a store that cannot be read is counted, never repaired.
// A corpus that is not there is a typed gap that says where it was looked for.
//
//   makeCorpus({ stores, root, rowsOf }) -> { state(), recall(name, { words, limit }) }
//
// What would prove it wrong: a quoted passage that is not the bytes at the address given; a passage that does not hold the name; a write into a corpus store.
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL, fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const FRESH_MS = 15 * 60e3;      // declared dial: the index is read again after this long, so documents read since are met
const AROUND = 360;              // declared dial: bytes either side of a mention a passage may reach
const OPENED = 120;              // declared dial: passages opened per question before ranking

export function corpusPlaces(env = process.env) {
  const home = env.CORPUS_HOME || path.join(process.env.HOME ?? "", "Documents", "claude code", "eo-frontier");
  return { stores: env.CORPUS_STORES || path.join(home, "zenodotus-pharos"), root: env.CORPUS_ROOT || path.join(home, "Zenodotus") };
}

/** a byte offset moved back to the start of a UTF-8 character */
const boundary = (b, i) => { let k = Math.max(0, Math.min(i, b.length)); while (k > 0 && k < b.length && (b[k] & 0xc0) === 0x80) k--; return k; };
const STOP = new Set([".", "!", "?"].map((c) => c.charCodeAt(0)));
/** the passage around a mention: back to the sentence or paragraph start, forward to its end, within the declared reach */
function passageAt(b, s, len) {
  let a = Math.max(0, s - AROUND), z = Math.min(b.length, s + len + AROUND);
  for (let i = s - 1; i > a; i--) if ((STOP.has(b[i]) && (b[i + 1] === 32 || b[i + 1] === 10)) || (b[i] === 10 && b[i - 1] === 10)) { a = i + 1; break; }
  for (let i = s + len; i < z; i++) if ((STOP.has(b[i]) && (i + 1 >= b.length || b[i + 1] === 32 || b[i + 1] === 10 || b[i + 1] === 13)) || (b[i] === 10 && b[i + 1] === 10)) { z = STOP.has(b[i]) ? i + 1 : i; break; }
  a = boundary(b, a); z = boundary(b, z);
  while (a < z && (b[a] === 32 || b[a] === 10 || b[a] === 13)) a++;
  return { start: a, end: z, text: b.subarray(a, z).toString("utf8").split("\r").join("").split("\n").join(" ").split("  ").join(" ").trim() };
}
/** a file's name said as a title: the folder it sits in, and its name without the number and the ending */
const titleOf = (p) => { const parts = String(p).split("/"), file = parts.at(-1), stem = file.slice(0, file.lastIndexOf(".") > 0 ? file.lastIndexOf(".") : file.length); return `${stem.split("_").join(" ").split("-").join(" ")} (${parts.length > 2 ? parts.at(-2) : parts[0]})`; };

/** The names in a question that the thread does NOT hold: the only ones the corpus is asked about. A name is the reader's chunk ("Marie Curie" is one name of two rows), and `held(name)` says whether the thread already has it.
 *  Found 2026-12-11: the names of "Is Ana taller than Dee?" were joined into ONE string, "Ana Dee", and that string was compared with the single names the thread holds, so it was never held, and a question about two people the person
 *  had just told about built the whole corpus index: 255 MB of pharos entries decoded on the main thread, about 20 s with the server unable to answer anything, and 1 GB of heap kept for good. */
export function outsideNames(rows, held) {
  const KIN = ["compound", "flat", "flat:name"], list = Array.isArray(rows) ? rows : [];
  const heads = list.filter((r) => r.upos === "PROPN" && !(KIN.includes(r.deprel) && list.some((x) => x.id === r.head && x.upos === "PROPN")));
  const chunk = (n) => [n, ...list.filter((r) => r.head === n.id && r.upos === "PROPN" && KIN.includes(r.deprel))].sort((a, b) => a.id - b.id).map((r) => r.form).join(" ");
  return [...new Set(heads.map(chunk))].filter((n) => !held(n));
}

export function makeCorpus({ stores = corpusPlaces().stores, root = corpusPlaces().root, rowsOf = null, pharosHome = process.env.PHAROS_HOME || path.resolve(HERE, "..", "..", "pharos") } = {}) {
  let built = null, building = null;
  async function build() {
    if (!fs.existsSync(stores) || !fs.existsSync(path.join(stores, "ingest-checkpoint.jsonl"))) return { on: false, why: `no ingested corpus at ${stores} (set CORPUS_STORES and CORPUS_ROOT)` };
    const P = await import(pathToFileURL(path.join(pharosHome, "lib", "pharos.mjs")).href);
    const paths = new Map();
    for (const line of fs.readFileSync(path.join(stores, "ingest-checkpoint.jsonl"), "utf8").split("\n")) if (line) { try { const j = JSON.parse(line); paths.set(`doc:${j.sha256}`, j.path); } catch { /* a torn last line */ } }
    const index = new Map(), docs = new Set(); let unread = 0;
    for (const d of fs.readdirSync(stores).filter((x) => x.startsWith("model-") && !x.includes("test"))) {
      let list; try { list = P.entries(P.open("model", { dir: path.join(stores, d), writer: "fold-recall-reader", format: "phb", frame: false })); } catch { unread++; continue; }   // frame: false — pharos writes nothing
      for (const e of list) if (e.kind === "activation") {
        const src = e.body.source ?? e.addr.slice("activation:".length), beings = Array.isArray(e.body.beings) ? e.body.beings : [[e.body.ref, e.body.spans]];
        docs.add(src);
        for (const [ref, spans] of beings) { if (!ref || !spans?.length) continue; let m = index.get(ref); if (!m) index.set(ref, (m = new Map())); m.set(src, spans.slice(0, 40)); }
      }
    }
    // referents by the last word of their id, so a surname finds "leo_tolstoy" without scanning 80,000 ids
    const byWord = new Map();
    for (const ref of index.keys()) { const words = ref.slice(ref.lastIndexOf(":") + 1).split("_"); const w = words.at(-1); if (!byWord.has(w)) byWord.set(w, []); byWord.get(w).push({ ref, words }); }
    return { on: true, at: Date.now(), paths, index, byWord, documents: docs.size, ingested: paths.size, unread };
  }
  async function ready() {
    if (built && (!built.on || Date.now() - built.at < FRESH_MS)) return built;
    building ??= build().then((x) => { built = x; building = null; return x; }, (e) => { building = null; return (built = { on: false, why: `the corpus could not be read: ${String(e?.message ?? e).slice(0, 120)}` }); });
    return built?.on ? built : building;   // a stale index serves while the new one is built
  }
  const state = () => (!built ? { on: null, why: "not read yet" } : built.on ? { on: true, documentsRead: built.documents, documentsIngested: built.ingested, referents: built.index.size, ...(built.unread ? { storesUnread: built.unread } : {}) } : built);

  /** recall(name, { words, limit }) -> { ok, passages: [{ text, title, path, address, shared: [..] }], documents, searched } */
  async function recall(name, { words = [], limit = 3, english = true } = {}) {
    const c = await ready(); if (!c.on) return { ok: false, gap: "corpus_unavailable", why: c.why };
    const want = String(name ?? "").toLowerCase().split(" ").filter(Boolean); if (!want.length) return { ok: false, gap: "needs_argument" };
    // the referents that ARE that name: the same words, or the same words with at most one given name before them ("tolstoy" -> "leo_tolstoy"), never a longer title that merely ends in it
    const refs = (c.byWord.get(want.at(-1)) ?? []).filter((x) => want.every((w) => x.words.includes(w)) && x.words.length <= want.length + 1);
    if (!refs.length) return { ok: false, gap: "not_in_corpus", documents: c.documents };
    const where = new Map(); for (const { ref } of refs) for (const [doc, spans] of c.index.get(ref)) where.set(doc, [...(where.get(doc) ?? []), ...spans]);
    const ordered = [...where.keys()].map((doc) => ({ doc, p: c.paths.get(doc) })).filter((x) => x.p).sort((a, b) => (a.p.startsWith("02-") ? 0 : 1) - (b.p.startsWith("02-") ? 0 : 1) || where.get(b.doc).length - where.get(a.doc).length);
    const asked = new Set(words.map((w) => String(w).toLowerCase())), found = []; let opened = 0;
    for (const { doc, p } of ordered) {
      if (opened >= OPENED) break;
      let bytes; try { bytes = fs.readFileSync(path.join(root, p)); } catch { continue; }
      let last = -1;
      for (const [s, len] of where.get(doc).sort((a, b) => a[0] - b[0]).slice(0, 12)) {
        if (s < last || opened >= OPENED) continue;
        const x = passageAt(bytes, s, len); last = x.end; opened++;
        if (x.text.length < 40 || !want.every((w) => x.text.toLowerCase().includes(w))) continue;   // the bytes at the address must hold the name (a file changed since it was read does not)
        const rows = rowsOf ? rowsOf(x.text) ?? [] : [];
        if (english && rows.length && rows.filter((r) => ["the", "of", "and", "was", "is", "in", "to", "a", "he", "she"].includes(String(r.form).toLowerCase())).length < 2) continue;   // an English question is answered with English passages (the function words say so)
        const shared = [...new Set(rows.map((r) => String(r.lemma ?? r.form).toLowerCase()).filter((l) => asked.has(l)))];
        found.push({ text: x.text, title: titleOf(p), path: p, address: `${p}#b${x.start}-${x.end}`, shared, encyclopedic: p.startsWith("02-"), says: rows.some((r) => r.deprel === "cop" || (r.upos === "AUX" && String(r.lemma).toLowerCase() === "be")) });
      }
    }
    found.sort((a, b) => b.shared.length - a.shared.length || Number(b.encyclopedic) - Number(a.encyclopedic) || Number(b.says) - Number(a.says) || a.text.length - b.text.length);
    const seen = new Set(), passages = found.filter((x) => !seen.has(x.path) && seen.add(x.path)).slice(0, limit);
    return passages.length ? { ok: true, passages, documents: where.size, read: c.documents, ingested: c.ingested } : { ok: false, gap: "not_in_corpus", documents: where.size };
  }
  return { state, recall, ready };
}
