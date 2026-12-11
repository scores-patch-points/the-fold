// chat/own-local-worker.mjs — runs in a worker thread (own-local.mjs): READS A LOCAL SOURCE, READ-ONLY, and posts the units that hold what the question names.
// It never writes, never follows a network address, and stops at its own deadline with what it has. A unit is a block of a file, a row of a database, or an entry of a pharos log; the lookup's admission
// (source-answer.mjs) weighs the sentences afterwards, exactly as it weighs a web page's, so what is read here is only a candidate.
import { parentPort, workerData as W } from "node:worker_threads";
import fs from "node:fs";
import path from "node:path";

parentPort.postMessage({ started: true });   // the caller's time box starts now: a busy machine can take seconds to get a worker this far
const { kind, root, names, content, L } = W, deadline = Date.now() + L.budgetMs;   // the clock starts when the work does
const low = (s) => String(s).toLowerCase();
const late = () => Date.now() > deadline;
/** the unit's score: 0 unless it holds every name the question uses (as the admission requires); then the names plus the content words it holds. No name: the content words it holds. */
const score = (text) => {
  const t = low(text);
  if (names.length && !names.every((n) => t.includes(low(n)))) return 0;
  return (names.length ? names.length : 0) + content.filter((c) => t.includes(low(c))).length;
};
const squash = (s) => { const out = []; let w = ""; for (const c of s) { if (c === " " || c === "\n" || c === "\t" || c === "\r") { if (w) { out.push(w); w = ""; } } else w += c; } if (w) out.push(w); return out.join(" "); };
const stripTags = (s) => { let out = "", inside = false; for (const c of s) { if (c === "<") inside = true; else if (c === ">" && inside) inside = false; else if (!inside) out += c; } return out; };
/** the prose values of a parsed JSON value, in order: a value with a space in it (ids, dates and addresses have none); markup inside a value is dropped */
const prose = (x, out = []) => {
  if (Array.isArray(x)) for (const v of x) prose(v, out);
  else if (x && typeof x === "object") for (const v of Object.values(x)) prose(v, out);
  else if (typeof x === "string") { const t = squash(stripTags(x)); if (t.includes(" ") && !t.startsWith("http://") && !t.startsWith("https://") && out.at(-1) !== t) out.push(t); }
  return out;
};
const found = [];   // { score, title, url, text }
const end = (t) => (t.endsWith(".") || t.endsWith("!") || t.endsWith("?") ? t : `${t}.`);
/** A ROW AS A STATEMENT, not a dump (found live 2026-12-09: "id: 1. name: Larry Ellison. note: ..."). The cell that holds what the question names is the subject, and the others are said of it; the key column (a fact of the
 *  schema) is an address, not something said. Where the names are spread over several cells, the cells are kept as the file labels them. `record` is the labelled form, kept for whoever words it. */
const renderRow = (cells) => {
  const holds = (t) => (names.length ? names.every((n) => low(t).includes(low(n))) : content.some((c) => low(t).includes(low(c))));
  const subject = cells.find(([, v]) => holds(v)), record = cells.map(([k, v]) => `${k}: ${end(v)}`).join(" ");
  if (!subject) return { text: record, record };
  const rest = cells.filter((c) => c !== subject);
  return { text: end(rest.length ? `${subject[1]} — ${rest.length === 1 ? rest[0][1] : rest.map(([k, v]) => `${k}: ${v}`).join("; ")}` : subject[1]), record };
};
const keep = (u) => { if (u.score > 0) found.push(u); if (found.length > 4 * L.candidates) { found.sort((a, b) => b.score - a.score); found.length = 2 * L.candidates; } };
let scanned = 0, partial = false;

// ---- a folder or a file: the blocks of its text files that hold what is asked
const SKIP_DIRS = new Set(["node_modules", "__pycache__", "site-packages"]);
const SKIP_EXT = new Set([".pem", ".key", ".p12", ".pfx", ".keystore", ".jks", ".kdbx"]);   // keys are never read, whatever folder they are in
function* walk(dir, depth) {
  let ents; try { ents = fs.readdirSync(dir, { withFileTypes: true }); } catch { return; }
  for (const e of ents.sort((a, b) => a.name.localeCompare(b.name))) {
    if (e.name.startsWith(".")) continue;   // dot-folders and dot-files (.git, .ssh, .env) are not read
    const p = path.join(dir, e.name);
    if (e.isDirectory()) { if (depth < L.depth && !SKIP_DIRS.has(e.name)) yield* walk(p, depth + 1); }
    else if (e.isFile() && !SKIP_EXT.has(path.extname(e.name).toLowerCase())) yield p;
  }
}
function files() {
  let bytes = 0, n = 0;
  const one = fs.statSync(root).isFile() ? [root] : walk(root, 0);
  for (const f of one) {
    if (late() || n >= L.files || bytes >= L.bytes) { partial = true; break; }
    let st; try { st = fs.statSync(f); } catch { continue; }
    if (st.size > L.fileBytes) continue;
    let buf; try { buf = fs.readFileSync(f); } catch { continue; }
    if (buf.subarray(0, 4096).includes(0)) continue;   // a binary file
    n++; bytes += buf.length; scanned++;
    let text = buf.toString("utf8"); const ext = path.extname(f).toLowerCase();
    if (ext === ".json" || ext === ".jsonl") { try { text = (ext === ".jsonl" ? text.split("\n").filter(Boolean).flatMap((l) => prose(JSON.parse(l))) : prose(JSON.parse(text))).join("\n\n"); } catch { /* not JSON after all: read as text */ } }   // each prose value is a block of its own
    const blocks = text.split("\n\n").map(squash).filter(Boolean),   // a hard-wrapped paragraph is one run of text, so no sentence is cut at a line's end
       rel = root === f ? path.basename(f) : path.relative(root, f);
    const mine = blocks.map((b) => ({ b, s: score(b) })).filter((x) => x.s > 0);
    if (!mine.length) continue;
    mine.sort((a, b) => b.s - a.s);
    const top = mine.slice(0, L.blocks);
    keep({ score: top.reduce((t, x) => t + x.s, 0), title: rel, url: `file://${f}`, text: top.map((x) => x.b.slice(0, L.blockChars)).join("\n") });
  }
}

// ---- a SQLite file: every table's text columns, searched with bound parameters (nothing the person or the question typed is ever part of the SQL text)
async function database() {
  const { DatabaseSync } = await import("node:sqlite");
  const db = new DatabaseSync(root, { readOnly: true });
  const q = (id) => `"${String(id).split('"').join('""')}"`;   // an identifier read from the file's own schema, quoted
  const like = (w) => `%${low(w).split("\\").join("\\\\").split("%").join("\\%").split("_").join("\\_")}%`;
  const tables = db.prepare("SELECT name FROM sqlite_master WHERE type IN ('table','view') AND name NOT LIKE 'sqlite_%' ORDER BY name").all().slice(0, L.tables);
  for (const { name } of tables) {
    if (late()) { partial = true; break; }
    const cols = db.prepare(`PRAGMA table_info(${q(name)})`).all(), keys = new Set(cols.filter((c) => c.pk > 0).map((c) => c.name));
    const text = cols.filter((c) => { const t = String(c.type ?? "").toUpperCase(); return t === "" || t.includes("CHAR") || t.includes("TEXT") || t.includes("CLOB") || t.includes("JSON"); });
    if (!text.length) continue;
    const group = () => `(${text.map((c) => `lower(${q(c.name)}) LIKE ? ESCAPE '\\'`).join(" OR ")})`;   // one word, held by some text column
    const words = names.length ? names : content; if (!words.length) continue;
    const where = names.length ? words.map(group).join(" AND ") : `(${words.map(group).join(" OR ")})`;   // names: each held somewhere in the row; no name: any content word
    const params = words.flatMap((w) => text.map(() => like(w)));
    let rows;
    try { rows = db.prepare(`SELECT rowid AS __rowid, * FROM ${q(name)} WHERE ${where} LIMIT ${L.rowsPerTable}`).all(...params); }
    catch { try { rows = db.prepare(`SELECT * FROM ${q(name)} WHERE ${where} LIMIT ${L.rowsPerTable}`).all(...params); } catch { continue; } }
    for (const r of rows) {
      scanned++;
      const { __rowid, ...cells } = r;
      const { text: body, record } = renderRow(Object.entries(cells).filter(([k, v]) => v !== null && typeof v !== "object" && !keys.has(k)).map(([k, v]) => [k, String(v).slice(0, L.blockChars).trimEnd()]));
      keep({ whole: true, record, score: score(body), title: `${name}${__rowid !== undefined ? ` #${__rowid}` : ""}`, url: `file://${root}#${encodeURIComponent(name)}${__rowid !== undefined ? `/${__rowid}` : ""}`, text: body });
    }
  }
  db.close();
}

// ---- a pharos log: its entries, as they are written (JSON lines), read-only and not through the library's open(), which takes a writer's lock
function pharos() {
  const names_ = fs.readdirSync(root).filter((f) => f.endsWith(".jsonl")).sort();
  for (const f of names_) {
    for (const line of fs.readFileSync(path.join(root, f), "utf8").split("\n")) {
      if (!line) continue;
      if (++scanned % 500 === 0 && late()) { partial = true; return; }
      let e; try { e = JSON.parse(line); } catch { continue; }
      const said = prose(e.body).join(". "), text = said ? end(said) : `${e.kind ?? "entry"} ${e.addr ?? ""}.`;   // what the entry says; its kind and address are the title
      keep({ whole: true, record: text, score: score(text), title: `${e.kind ?? "entry"} ${e.addr ?? ""}`.trim(), url: `pharos:${path.basename(root)}#${String(e.id ?? "").slice(0, 12)}`, text });
    }
  }
}

try {
  if (kind === "files") files(); else if (kind === "database") await database(); else if (kind === "pharos") pharos();
  else throw new Error(`not a local source: ${kind}`);
  found.sort((a, b) => b.score - a.score);
  parentPort.postMessage({ ok: true, pages: found.slice(0, L.pages).map(({ title, url, text, whole, record }) => ({ title, url, text, ...(whole ? { whole: true, record: record ?? text } : {}) })), scanned, partial });
} catch (e) { parentPort.postMessage({ ok: false, gap: "unreadable", why: String(e?.message ?? e).slice(0, 120) }); }
