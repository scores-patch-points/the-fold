// eval/everyday/run.mjs — say the everyday messages to a running chat and keep what it answered.
//   node chat/eval/everyday/run.mjs --url=http://127.0.0.1:8871 --out=<file.jsonl> [--only=t01,f03] [--model=<name>] [--timeout=120]
// The out file holds replies: keep it outside the repository. Each scenario is one fresh chat (POST /api/new).
// The marks printed here are first signals only (a wanted word present, a forbidden one present, no reply); help and truth are judged by reading (score.mjs).
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const arg = (k, d = null) => process.argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d;
const URL_ = arg("url", "http://127.0.0.1:8871"), OUT = arg("out"), ONLY = arg("only")?.split(",") ?? null, MODEL = arg("model"), LIMIT = Number(arg("timeout", "120")) * 1000;
if (!OUT) { console.error("--out=<file.jsonl> is needed (outside the repository: it holds replies)"); process.exit(2); }
const set = JSON.parse(fs.readFileSync(arg("set", path.join(path.dirname(fileURLToPath(import.meta.url)), "messages.json")), "utf8"));
const post = async (route, body) => (await fetch(`${URL_}${route}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body), signal: AbortSignal.timeout(LIMIT) })).json();

fs.writeFileSync(OUT, "");
let n = 0;
for (const s of set.scenarios) {
  if (ONLY && !ONLY.some((o) => s.id === o || s.group === o)) continue;
  await post("/api/new", {});
  for (const [i, t] of s.turns.entries()) {
    const t0 = Date.now(); let r;
    try { r = await post("/api/chat", { message: t.say, ...(MODEL ? { model: MODEL } : {}) }); } catch (e) { r = { error: String(e?.name === "TimeoutError" ? "no reply in time" : e?.message ?? e) }; }
    const text = String(r.text ?? ""), low = text.toLowerCase();
    const row = { id: `${s.id}.${i + 1}`, group: s.group, say: t.say, want: t.want, reply: text, kind: r.kind ?? null, handled: r.handled ?? null, gap: r.gap ?? null, from: r.from ?? null,
      voice: r.voice ?? null, model: r.model ?? null, parts: r.parts ?? null, ms: Date.now() - t0, error: r.error ? String(r.error).slice(0, 200) : null,
      hit: t.any ? t.any.some((w) => low.includes(w.toLowerCase())) : null, bad: (t.not ?? []).some((w) => text.includes(w)) };
    fs.appendFileSync(OUT, `${JSON.stringify(row)}\n`); n++;
    console.log(`${row.id}\t${row.ms}ms\t${row.error ? "ERR" : row.bad ? "BAD" : row.hit === false ? "miss" : ""}\t${t.say}  ->  ${text.slice(0, 160).split("\n").join(" ")}`);
  }
}
console.log(`${n} messages -> ${OUT}`);
