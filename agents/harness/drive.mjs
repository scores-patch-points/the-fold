#!/usr/bin/env node
// drive.mjs — run conversations against the chat engine in this process: no port, no shared thread, own log.
// /api/new on a running Fold replaces its one thread for everyone, so agents test here instead.
//   CHAT_PHAROS_DIR=<scratch> node agents/harness/drive.mjs cases.json out.json
// cases.json: [{ "id": "...", "turns": ["text", { "say": "text", "disclose": true }] }]
// FOLD_PINS_FROM  where the pins resolve (default: this repo, so the pins name sibling checkouts)
// It mirrors native/chat/server.mjs's turn path (turn, then weaveSay / weaveQuestion).
// A case may name "persona": "<path in the collection>". Cases in one run share one log, each in its own thread.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const [casesFile, outFile] = process.argv.slice(2);
if (!casesFile || !outFile) { console.error("usage: drive.mjs cases.json out.json"); process.exit(2); }
const dir = process.env.CHAT_PHAROS_DIR ? path.resolve(process.env.CHAT_PHAROS_DIR) : null;
if (!dir || dir.startsWith(path.join(os.homedir(), ".pharos"))) { console.error("drive.mjs: set CHAT_PHAROS_DIR to a scratch directory (never ~/.pharos)"); process.exit(2); }
fs.mkdirSync(dir, { recursive: true });

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
if (!fs.existsSync(path.join(ROOT, "fold.json"))) { console.error("drive.mjs: typed gap: no fold.json at the repo root (it names the sibling checkouts this harness runs)"); process.exit(2); }
const pins = JSON.parse(fs.readFileSync(path.join(ROOT, "fold.json"), "utf8"));
const base = path.resolve(process.env.FOLD_PINS_FROM || ROOT);
const at = Object.fromEntries(Object.entries(pins).map(([n, p]) => [n, path.resolve(base, p)]));
process.env.JANUS_HOME ||= at.janus;
process.env.PHAROS_HOME ||= at.pharos;
process.env.PENELOPE_HOME ||= at.penelope;
if (at.mathjs) process.env.MATHJS_DIR ||= at.mathjs;
process.env.KHORA_NO_PHAROS_GATE ||= "1";
process.env.FOLD_KEEP_STEPS ||= "4";
process.env.FOLD_LONGFORM ||= "1";
process.env.FOLD_LONGFORM_FREEFORM ||= "1";
process.env.OLLAMA_URL = "http://127.0.0.1:1"; // no model of any kind, as bin/fold.mjs does

const load = (rel) => import(pathToFileURL(path.join(at.khora, "native", rel)).href);
const { makeThread } = await load("chat/thread.mjs");
const { openLog, weaveSay, weaveQuestion } = await load("chat/record.mjs");
const { mountJanus } = await load("chat/janus-door.mjs");
const { disclose } = await load("chat/disclose.mjs");
let know = null;
// KNOW_OFF=1 runs with no givers (no outside lookups): faster, and nothing outside can colour a reply
if (process.env.KNOW_OFF !== "1") try { know = (await load("demo/knowledge.mjs")).makeKnowledge(); } catch (e) { console.error("givers unavailable:", String(e?.message ?? e).slice(0, 120)); }
const log = openLog();
const janus = await mountJanus({ dir });
const HL = process.env.HL_DOOR || "http://127.0.0.1:11450";

const cases = JSON.parse(fs.readFileSync(casesFile, "utf8"));
const out = [];
const save = () => fs.writeFileSync(outFile, JSON.stringify({ at: new Date().toISOString(), engine: at.khora, pharos: dir, janus: janus.on ? "on" : janus.why, givers: !!know, cases: out }, null, 1));
for (const c of cases) {
  const thread = await makeThread({ hl: HL, know, janus, log });
  const row = { id: c.id, thread: thread.id, turns: [] };
  out.push(row);
  // "persona": a path in the persona collection (fetched from GitHub by the engine's own reader, as the server does)
  if (c.persona) {
    const P = await load("chat/personas.mjs");
    const it = (await P.listPersonas()).find((x) => x.path === c.persona);
    if (!it) { row.error = `persona not in the collection: ${c.persona}`; save(); continue; }
    const read = await P.readPersona(await P.fetchPrompt(it.path), { source: it.path });
    await thread.setPersona({ ...read, name: read.name ?? it.name, label: it.label ?? it.name, vendor: it.vendor, path: it.path });
    row.persona = c.persona;
  }
  for (const t of c.turns) {
    const say = typeof t === "string" ? t : t.say;
    const t0 = Date.now();
    try {
      const r = await thread.turn(say);
      if (r.type === "read") weaveSay(log, thread.id, say, r, thread.engine.S.read?.cast);
      else {
        weaveQuestion(log, r);
        for (const g of r.introduced ?? []) weaveSay(log, thread.id, g.text, g.read, thread.engine.S.read?.cast, { given: g.source });
      }
      const reply = { kind: r.type, handled: r.type === "read" ? true : r.handled, text: r.text, gap: r.gap ?? null, from: r.from ?? null, cites: r.cites ?? [], evidence: r.evidence ?? [], trace: r.trace ?? [], tools: r.tools ?? [], calc: r.calc ?? null, acts: r.acts ?? null, facts: r.facts ?? null };
      if (typeof t === "object" && t.disclose) reply.disclose = await disclose({ answer: r.text ?? "", sources: (r.cites ?? []).map((x, i) => ({ key: String(i), text: x.quote ?? "" })), strict: r.handled === false, calc: r.calc ?? null }, { thread });
      row.turns.push({ say, ms: Date.now() - t0, ...reply });
    } catch (e) {
      row.turns.push({ say, ms: Date.now() - t0, error: String(e?.stack ?? e).slice(0, 600) });
    }
    save();
    const x = row.turns.at(-1);
    console.log(`[${c.id}] ${say.slice(0, 80)}\n    -> ${x.error ? "ERROR " + x.error.slice(0, 160) : `${x.kind}/${x.gap ?? "-"} cites=${x.cites.length} ${x.ms}ms ${JSON.stringify(String(x.text ?? "").slice(0, 200))}`}`);
  }
  row.state = thread.state();
  save();
}
process.exit(0);
