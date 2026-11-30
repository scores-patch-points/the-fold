#!/usr/bin/env node
// Scores the engine in process on a frozen set: right / wrong (a confident answer that is not the one) / gap (an honest "not told" where an answer was wanted).
//   node e2e/held-out.mjs [--engine <Zenodotus>] [--out results.json] [--compare earlier.json]
// Set CHAT_PHAROS_DIR to a scratch directory (every turn is written), CHAT_CORPUS=off, OLLAMA_URL=http://127.0.0.1:1.
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

const arg = (n, d = null) => { const i = process.argv.indexOf(`--${n}`); return i < 0 ? d : process.argv[i + 1]; };
// the engine is the one fold.json pins (beside this checkout, or beside FOLD_PINS_FROM), as bin/fold.mjs resolves it
const root = new URL("..", import.meta.url).pathname, pinned = path.resolve(process.env.FOLD_PINS_FROM ?? root, JSON.parse(fs.readFileSync(path.join(root, "fold.json"), "utf8")).khora);
const engine = arg("engine", pinned), set = JSON.parse(fs.readFileSync(new URL("held-out-zola.json", import.meta.url), "utf8")).cases;
const { makeThread } = await import(pathToFileURL(path.join(engine, "native", "chat", "thread.mjs")).href);
const rows = [];
for (const [told, ask, want, rule] of set) {
  const th = await makeThread({ hl: "http://127.0.0.1:1", know: null }); await th.turn(told); const r = await th.turn(ask);
  const text = String(r.text ?? ""), low = text.toLowerCase(), said = r.handled !== false;
  const exact = rule?.startsWith("exact:") ? rule.slice(6).split("|").some((x) => low.replace(/\.$/, "") === x) : null;   // regex-ok: the final period of a reply, not a reading of language
  const verdict = want === null ? (said ? "wrong" : "right") : !said ? "gap" : (exact ?? low.includes(want)) ? "right" : "wrong";
  rows.push({ told, ask, want, verdict, kind: r.type, gap: r.gap ?? null, text: text.slice(0, 160) });
}
const n = (v) => rows.filter((r) => r.verdict === v).length;
console.log(`right ${n("right")}  wrong ${n("wrong")}  gap ${n("gap")}   of ${rows.length}`);
for (const r of rows.filter((x) => x.verdict !== "right")) console.log(`  ${r.verdict.padEnd(5)} ${r.told} / ${r.ask} -> ${r.text}`);
const before = arg("compare") ? JSON.parse(fs.readFileSync(arg("compare"), "utf8")).rows : null;
if (before) { console.log("changed from the earlier run:"); rows.forEach((r, i) => { if (r.verdict !== before[i].verdict) console.log(`  ${before[i].verdict} -> ${r.verdict}: ${r.ask} (${before[i].text.slice(0, 60)} -> ${r.text.slice(0, 60)})`); }); }
if (arg("out")) fs.writeFileSync(arg("out"), JSON.stringify({ at: new Date().toISOString(), engine, rows }, null, 1));
process.exit(0);
