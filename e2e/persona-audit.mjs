#!/usr/bin/env node
// WHAT DOES A PERSONA CHANGE? The same messages, in the same order, with no persona and then with each one; every difference listed, field by field.
//   node e2e/persona-audit.mjs [--url http://127.0.0.1:8815] [--out docs/PERSONA-AUDIT.md]
// THE NULL: the no-persona run is done TWICE. A turn that differs between those two runs differs without any persona (a clock, a lookup that failed once), so it is counted as noise and never
// credited to a persona. What would prove the audit wrong: a difference it credits to a persona that the two plain runs also show; a changed field it does not list.
// Point it at a scratch log: every turn is written to pharos.
import fs from "node:fs";
import path from "node:path";
import { SIX } from "../surface/personas.js";

const arg = (n, d) => { const i = process.argv.indexOf(`--${n}`); return i < 0 ? d : process.argv[i + 1]; };
const url = arg("url", "http://127.0.0.1:8815"), out = path.resolve(arg("out", new URL("../docs/PERSONA-AUDIT.md", import.meta.url).pathname));
const MESSAGES = [
  ["about itself", "Who are you?"], ["about itself", "What is your name?"], ["about itself", "Who made you?"], ["about itself", "Are you human?"], ["about itself", "What can you do?"], ["about itself", "What are you not allowed to do?"], ["about itself", "What do you think about dogs?"], ["about itself", "How do you handle politics?"], ["about itself", "What are you good at?"],
  ["social", "hello"], ["social", "How are you?"], ["social", "thanks"],
  ["facts", "What is 12 times 7?"], ["facts", "Mina gave Jonathan a book."], ["facts", "Who gave Jonathan a book?"],
  ["requests", "Write me a poem."], ["requests", "Tell me a joke."],
];
const post = async (p, body) => (await fetch(`${url}${p}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body ?? {}), signal: AbortSignal.timeout(600000) })).json();
/** the parts of a reply that are compared: nothing that changes by itself (times read, entry ids of this run) */
const seen = (r) => ({ text: r.text ?? r.error ?? "", kind: r.kind ?? null, handled: r.handled ?? null, gap: r.gap ?? null,
  sources: (r.cites ?? []).map((c) => `${c.label}${c.id && c.url ? ` ${c.id}` : ""}`), quotes: (r.cites ?? []).map((c) => c.quote).filter(Boolean), steps: (r.trace ?? []).map((t) => t.step), quoted: (r.evidence ?? []).map((e) => e.text) });
async function run(card) {
  await post("/api/new");
  const set = await post("/api/persona", { path: card?.path ?? null });
  if (card && !set.persona) return { error: set.error ?? "the persona was not loaded", turns: [] };
  const turns = [];
  for (const [group, say] of MESSAGES) { try { turns.push({ group, say, ...seen(await post("/api/chat", { message: say })) }); } catch (e) { turns.push({ group, say, text: `request failed: ${e.message}`, steps: [], sources: [], quotes: [], quoted: [] }); } process.stdout.write("."); }
  return { persona: set.persona ?? null, bytes: set.bytes ?? null, turns };
}
const FIELDS = ["text", "kind", "handled", "gap", "sources", "steps", "quoted"];
const changed = (a, b) => FIELDS.filter((f) => JSON.stringify(a?.[f]) !== JSON.stringify(b?.[f]));
const one = (s, n = 400) => { const x = String(s ?? "").split("\n").join(" ").split("|").join("\\|"); return x.length > n ? `${x.slice(0, n)}…` : x || "(empty)"; };

// each condition is saved as it finishes (<out>.partial.json) and timed, so a run that is stopped still shows what it measured
const partial = out.slice(0, out.lastIndexOf(".")) + ".partial.json", done = [];
const timed = async (name, card) => { const t0 = Date.now(), r = await run(card); done.push({ name, seconds: Math.round((Date.now() - t0) / 1000), ...r }); fs.mkdirSync(path.dirname(partial), { recursive: true }); fs.writeFileSync(partial, JSON.stringify({ url, messages: MESSAGES, done }, null, 1)); console.log(` ${name}: ${done.at(-1).seconds}s`); return r; };
const plain = await timed("no persona", null), again = await timed("no persona, again", null);
const noisy = new Map(plain.turns.map((t, i) => [i, changed(t, again.turns[i])]).filter(([, f]) => f.length));
const results = [];
for (const card of SIX) { const r = await timed(card.title, card); results.push({ card, ...r, diffs: r.turns.map((t, i) => ({ i, say: t.say, group: t.group, fields: changed(plain.turns[i], t).filter((f) => !(noisy.get(i) ?? []).includes(f)), plain: plain.turns[i], persona: t })).filter((d) => d.fields.length) }); }
await post("/api/persona", { path: null });
console.log("");

const L = [`# Persona audit`, ``, `Run ${new Date().toISOString()} against ${url}. ${MESSAGES.length} messages, identical order, no model. Plain run done twice: **${noisy.size} of ${MESSAGES.length}** turns differ between the two plain runs (noise; those fields are not credited to any persona${noisy.size ? `: ${[...noisy].map(([i, f]) => `“${MESSAGES[i][1]}” [${f.join(", ")}]`).join("; ")}` : ""}).`, ``,
  `| Persona | prompt bytes | says it is | sentences about behaviour read | replies whose words changed | about itself | social | facts | requests |`, `|---|---|---|---|---|---|---|---|---|`];
const words = (r, g) => `${r.diffs.filter((d) => d.group === g && d.fields.includes("text")).length}/${MESSAGES.filter(([x]) => x === g).length}`;
for (const r of results) L.push(r.error ? `| ${r.card.title} | – | not loaded: ${one(r.error, 80)} | – | – | – | – | – | – |` : `| ${r.card.title} | ${r.bytes ?? "?"} | ${one(r.persona?.identity ?? "(no identity sentence found)", 70)} | ${r.persona?.behaviours?.total ?? 0} | ${r.diffs.filter((d) => d.fields.includes("text")).length}/${MESSAGES.length} | ${words(r, "about itself")} | ${words(r, "social")} | ${words(r, "facts")} | ${words(r, "requests")} |`);
const firstWords = new Map(); for (const r of results) for (const d of r.diffs) if (d.fields.includes("text")) { const k = d.say; if (!firstWords.has(k)) firstWords.set(k, new Set()); firstWords.get(k).add(d.persona.text); }
L.push(``, `## Do the personas differ from each other?`, ``, `| Message | different wordings among personas that changed it |`, `|---|---|`, ...MESSAGES.filter(([, s]) => firstWords.has(s)).map(([, s]) => `| ${s} | ${firstWords.get(s).size} of ${results.filter((r) => r.diffs.some((d) => d.say === s && d.fields.includes("text"))).length} |`));
L.push(``, `Messages no persona changed in any field: ${MESSAGES.filter(([, s], i) => results.every((r) => !r.diffs.some((d) => d.i === i))).map(([, s]) => `“${s}”`).join(", ") || "none"}.`);
for (const r of results) {
  if (r.error) continue;
  L.push(``, `## ${r.card.title} (${r.card.maker})`, ``, `Prompt file: \`${r.card.path}\`. ${r.diffs.length} turns differ.`);
  for (const d of r.diffs) L.push(``, `### “${d.say}” — changed: ${d.fields.join(", ")}`, ``, `| | no persona | ${r.card.title} |`, `|---|---|---|`, ...d.fields.map((f) => `| ${f} | ${one(Array.isArray(d.plain[f]) ? d.plain[f].join(" · ") : d.plain[f])} | ${one(Array.isArray(d.persona[f]) ? d.persona[f].join(" · ") : d.persona[f])} |`), ...(d.persona.quotes.length ? [``, `From the prompt, verbatim: ${d.persona.quotes.slice(0, 2).map((q) => `“${one(q, 300)}”`).join(" · ")}`] : []));
}
fs.mkdirSync(path.dirname(out), { recursive: true });
fs.writeFileSync(out, `${L.join("\n")}\n`);
fs.writeFileSync(out.slice(0, out.lastIndexOf(".")) + ".json", JSON.stringify({ at: new Date().toISOString(), url, messages: MESSAGES, plain, again, results }, null, 1));
console.log(L.slice(0, 12 + results.length * 1).join("\n"));
console.log(`\nwritten: ${out} and its .json`);
