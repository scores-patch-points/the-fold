// native/chat/server.mjs — the chat app: one endpoint, no model.
//   node native/chat/server.mjs   →   http://localhost:4861
// What you say is read into the thread's fold; what you ask is answered from it (thread.mjs); everything is written to pharos
// (record.mjs). The same engine runs the book panel. The givers (the hyperlexicon, the dictionary, Wikidata) are reached only for what
// the thread cannot say, and a reply that used one says so.
import "./settings.mjs";   // before anything else: how the chat behaves, the same for every program that starts it
import * as PRIVACY from "./privacy.mjs";   // first: the door out is shut to the person's setting before anything else loads
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { makeThread, MATH } from "./thread.mjs";
import { openPhraseMemory } from "./phrase-memory.mjs";
import { openLog, weaveSay, weaveQuestion, weaveOne, LOG_DIR, warmGate } from "./record.mjs";
import { mountJanus } from "./janus-door.mjs";
import { listPersonas, fetchPrompt, readPersona, REPO, BRANCH, CACHE as PERSONA_CACHE } from "./personas.mjs";
import { createHash } from "node:crypto";
import { splitSentences } from "../../Zenodotus/native/adapters/text/spans.js";
import { disclose, LIMITS as DISCLOSE } from "./disclose.mjs";
import { translate, languageName } from "./translate.mjs";
import { makeCompare, CONTEXTS } from "./compare.mjs";
import { runProof } from "./belief-proof.mjs";
import { listModels, isInstalled, withModel, warm as warmModels, isRemote, REMOTE, recordingPrompts } from "./models.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT || 4861);
const know = await (async () => { try { const { makeKnowledge } = await import("../../Zenodotus/native/demo/knowledge.mjs"); return makeKnowledge(); } catch (e) { console.error("givers unavailable:", String(e?.message ?? e).slice(0, 120)); return null; } })();
const log = openLog();
// janus is mounted with its OWN door onto the same log (writer "janus"): its verdicts are its own entries, not the chat's. Not found = a
// typed gap in the state and in every reply that needed it (janus-door.mjs), never a silent degrade.
const janus = await mountJanus({ dir: LOG_DIR });
if (!janus.on) console.error("janus not mounted:", janus.why);
const HL = process.env.HL_DOOR || "http://127.0.0.1:11450";
let thread = await makeThread({ hl: HL, know, janus, log }), personaNow = null;
const compares = new Map();
let proofRunning = false;   // comparisons held by id (compare.mjs): in memory, so a restart ends them
// the phrase memory is the log's own and takes seconds to open (it folds the log): opened now, before anyone is waiting on a reply, not on the first message of a chat
if (process.env.FOLD_VARIANTS || process.env.FOLD_NAMES) { const t0 = Date.now(); openPhraseMemory(LOG_DIR).then(() => console.log(`phrase memory opened in ${Date.now() - t0} ms`)).catch((e) => console.error("phrase memory:", String(e?.message ?? e).slice(0, 120))); }

// THE PERSONA AS A GIVEN, named in full: which file of which collection, where to see it, when this machine fetched it. A reply says which persona was on, and a cite of its prompt carries all of it.
const personaCard = () => personaNow ? { label: personaNow.label, name: personaNow.name, vendor: personaNow.vendor, identity: personaNow.identity ?? null, path: personaNow.path, url: personaNow.url, retrieved: personaNow.retrieved ?? null } : null;
const fetchedAt = (p) => { try { return fs.statSync(path.join(PERSONA_CACHE, `${createHash("sha256").update(p).digest("hex").slice(0, 16)}.txt`)).mtime.toISOString(); } catch { return null; } };   // the cached copy's own time (fetchPrompt's file)
const personaCites = (cites, text) => { const z = personaNow; if (!z) return cites; return cites.map((c) => c.label !== `${z.label ?? z.name}'s prompt` ? c : { ...c, id: z.path, url: z.url, ...(z.retrieved ? { retrieved: z.retrieved } : {}), license: "CC0, as the collection declares",
  // the sentence of the prompt that says who it is, quoted only when the prompt holds the said words exactly and the answer is that saying
  ...(!c.quote && z.identityQuote && text === `I'm ${z.identity}.` ? { quote: z.identityQuote } : {}) }); };

// ONE PERSONA PER MESSAGE. The engine's thread holds one at a time, so a message that names its persona (or none) sets it just before its own turn, and
// turns go one after another: no message is answered as the persona another one chose. A prompt is read once and kept.
const personasRead = new Map();
async function loadPersona(pth) {
  if (personasRead.has(pth)) return personasRead.get(pth);
  const it = (await listPersonas()).find((x) => x.path === pth); if (!it) return null;   // only a listed path can be fetched
  const prompt = await fetchPrompt(it.path);
  const read = await readPersona(prompt, { source: `github.com/asgeirtj/system_prompts_leaks/${it.path}` });
  const holds = read.identity ? splitSentences(prompt).find((x) => x.text.includes(read.identity)) : null;
  const pz = { ...read, name: read.name ?? it.name, label: it.label ?? it.name, vendor: it.vendor, path: it.path, url: `https://github.com/${REPO}/blob/${BRANCH}/${it.path.split("/").map(encodeURIComponent).join("/")}`, retrieved: fetchedAt(it.path), identityQuote: holds?.text.trim() ?? null, bytes: prompt.length };
  personasRead.set(pth, pz); return pz;
}
/** → true, or false when the path is not in the collection (nothing changes) */
async function usePersona(pth) {
  if ((personaNow?.path ?? null) === (pth || null)) return true;
  const pz = pth ? await loadPersona(pth) : null; if (pth && !pz) return false;
  await thread.setPersona(pz); personaNow = pz; return true;
}
let turns = Promise.resolve();
const inTurn = (fn) => { const run = turns.then(fn); turns = run.catch(() => {}); return run; };

const json = (res, code, body) => { res.writeHead(code, { "content-type": "application/json" }); res.end(JSON.stringify(body)); };
const body = (req, max = 40000) => new Promise((ok) => { let b = ""; req.setEncoding("utf8"); req.on("data", (c) => { b += c; if (b.length > max) req.destroy(); }); req.on("end", () => ok(b)); });

http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://localhost:${PORT}`);
  if (req.method === "GET" && (url.pathname === "/" || url.pathname === "/index.html")) { res.writeHead(200, { "content-type": "text/html; charset=utf-8" }); return res.end(fs.readFileSync(path.join(HERE, "app.html"), "utf8")); }
  // THE DISCOURSE PANEL (discourse.mjs, discourse-panel.js): the chat's theory of the conversation, read off the thread's own ledger; the panel script is a file of this folder
  if (req.method === "GET" && url.pathname === "/api/discourse") { const at = url.searchParams.get("at"); if (at !== null && !Number.isInteger(Number(at))) return json(res, 400, { error: "at is a turn number" }); return json(res, 200, thread.discourse({ at: at === null ? null : Number(at) })); }   // ?at=<n>: the theory as it stood when turn n had ended
  if (req.method === "GET" && url.pathname === "/discourse-panel.css") { res.writeHead(200, { "content-type": "text/css; charset=utf-8", "cache-control": "no-cache" }); return res.end(fs.readFileSync(path.join(HERE, "discourse-panel.css"), "utf8")); }
  if (req.method === "GET" && url.pathname === "/discourse-panel.js") { res.writeHead(200, { "content-type": "text/javascript; charset=utf-8", "cache-control": "no-cache" }); return res.end(fs.readFileSync(path.join(HERE, "discourse-panel.js"), "utf8")); }
  if (req.method === "GET" && url.pathname === "/api/state") return json(res, 200, { ...thread.state(), pharos: LOG_DIR, givers: !!know, math: MATH, persona: personaCard() });
  // WHICH MODELS ON THIS COMPUTER CAN TALK (models.mjs): the screen offers these and no other name is ever accepted
  if (req.method === "GET" && url.pathname === "/api/models") return json(res, 200, await listModels());
  // THE BELIEF GRAPH'S PROOF (belief-proof.mjs): a battery that can fail, run now on fresh threads, with the graph of the headline scenario. One at a time: it is not cheap.
  if (req.method === "POST" && url.pathname === "/api/belief/proof") {
    if (proofRunning) return json(res, 429, { error: "the proof is already running" });
    proofRunning = true;
    try { const out = await runProof({ makeThread: () => makeThread({ hl: HL, know }) }); return json(res, 200, out); }
    catch (e) { return json(res, 500, { error: String(e?.stack ?? e).slice(0, 400) }); } finally { proofRunning = false; }
  }
  // TWO MODELS, ONE CONVERSATION (compare.mjs): a session holds two threads, one per model, given the same messages; every turn comes back with both replies and the mechanical deltas between them.
  if (req.method === "POST" && url.pathname === "/api/compare/new") {
    try {
      const sent = JSON.parse((await body(req)) || "{}"), listed = await listModels(), names = listed.models.map((m) => m.name), sizeOf = (n) => parseFloat(listed.models.find((m) => m.name === n)?.size) || 0;
      // the arms: what the person asked for, else DeepSeek handed only the record and DeepSeek with the growing transcript (when the remote model is on offer), the engine's own model, and the largest local model installed beyond it
      const remote = names.find((n) => isRemote(n)), local = names.filter((n) => !isRemote(n)), mine = names.includes(listed.default) ? listed.default : local[0], bigger = local.filter((n) => n !== mine).sort((a, b) => sizeOf(b) - sizeOf(a))[0];
      const asked = Array.isArray(sent.arms) ? sent.arms.filter((a) => CONTEXTS[a?.context] && (a.context === "mechanical" || names.includes(a?.model))).map((a) => (a.context === "mechanical" ? { model: null, context: "mechanical" } : a)).slice(0, 6) : [];
      // the first arm is the reference: the chat ALONE, with no model, answers from its record, so what each model adds beyond it is the model's own
      const arms = asked.length ? asked : [{ model: null, context: "mechanical" }, ...(remote ? [{ model: remote, context: "record" }, { model: remote, context: "transcript" }] : []), ...(mine ? [{ model: mine, context: "record" }] : []), ...(bigger && sizeOf(bigger) > sizeOf(mine) ? [{ model: bigger, context: "record" }] : [])];
      if (arms.length < 2) return json(res, 400, { error: "two arms are needed, and fewer than two are on offer" });
      const c = makeCompare({ makeThread: () => makeThread({ hl: HL, know }), arms }); compares.set(c.id, c); if (compares.size > 8) compares.delete(compares.keys().next().value);
      return json(res, 200, { id: c.id, arms: c.arms, labels: c.labels, remote: c.arms.map((a) => a.context !== "mechanical" && isRemote(a.model)), contexts: CONTEXTS, options: listed.models.map((m) => ({ name: m.name, label: m.label ?? m.name, remote: !!m.remote })), summary: c.summary() });
    } catch (e) { return json(res, 500, { error: String(e?.message ?? e).slice(0, 300) }); }
  }
  if (req.method === "POST" && url.pathname === "/api/compare") {
    try {
      const sent = JSON.parse((await body(req)) || "{}"), c = compares.get(String(sent.id ?? "")); if (!c) return json(res, 404, { error: "that comparison is not held any more: start a new one" });
      const text = String(sent.message ?? "").trim(); if (!text) return json(res, 400, { error: "nothing to send" });
      const turn = await c.send(text); return json(res, 200, { turn, summary: c.summary(), ...(turn.heard?.length ? { turns: c.turns() } : {}) });   // the person's say judged earlier turns again: they come back too
    } catch (e) { return json(res, 500, { error: String(e?.stack ?? e).slice(0, 400) }); }
  }
  if (req.method === "GET" && url.pathname === "/api/compare") {
    const c = compares.get(url.searchParams.get("id") ?? ""); if (!c) return json(res, 404, { error: "that comparison is not held any more" });
    return json(res, 200, { id: c.id, arms: c.arms, labels: c.labels, remote: c.arms.map((x) => x.context !== "mechanical" && isRemote(x.model)), turns: c.turns(), summary: c.summary() });
  }
  // PRIVACY: whether this chat may ask the internet at all, and which sources; and what was asked of the door lately
  if (req.method === "GET" && url.pathname === "/api/privacy") return json(res, 200, PRIVACY.view());
  // TRY A SOURCE: a typed source is asked one question and what came back is shown, before it is added (thread.tryOwn)
  if (req.method === "POST" && url.pathname === "/api/sources/try") { try { return json(res, 200, await thread.tryOwn(JSON.parse((await body(req)) || "{}"))); } catch (e) { return json(res, 400, { error: String(e?.message ?? e).slice(0, 200) }); } }
  if (req.method === "POST" && url.pathname === "/api/privacy") { try { return json(res, 200, PRIVACY.change(JSON.parse((await body(req)) || "{}"))); } catch (e) { return json(res, 400, { error: String(e?.message ?? e).slice(0, 200) }); } }
  // PERSONAS: the list is the collection's file tree (names only); choosing one fetches that ONE prompt (size-capped, cached, read as text, never run)
  if (req.method === "POST" && url.pathname === "/api/new") { thread = await makeThread({ hl: HL, know, janus, log }); if (personaNow) await thread.setPersona(personaNow); return json(res, 200, { id: thread.id }); }
  if (req.method === "GET" && url.pathname === "/api/doors") return json(res, 200, { doors: thread.doors() });
  // EVERY WORD OF A REPLY, parsed and traced to the originals it came with (disclose.mjs): read-only, nothing is written and the thread is not changed
  if (req.method === "POST" && url.pathname === "/api/disclose") { try { return json(res, 200, await disclose(JSON.parse((await body(req, DISCLOSE.body)) || "{}"), { thread })); } catch (e) { return json(res, 500, { error: String(e?.stack ?? e).slice(0, 400) }); } }
  if (req.method === "GET" && url.pathname === "/api/personas") { try { return json(res, 200, { items: await listPersonas() }); } catch (e) { return json(res, 502, { error: String(e?.message ?? e) }); } }
  if (req.method === "POST" && url.pathname === "/api/persona") {
    try {
      const { path: pth } = JSON.parse((await body(req)) || "{}");
      if (!(await inTurn(() => usePersona(pth || null)))) return json(res, 400, { error: "that is not in the collection" });
      const pz = personaNow; if (!pz) return json(res, 200, { persona: null });
      return json(res, 200, { persona: { name: pz.name, label: pz.label, vendor: pz.vendor, identity: pz.identity, declaredTools: pz.declaredTools, source: pz.source, path: pz.path, url: pz.url, retrieved: pz.retrieved, foldSentences: !!pz.text, behaviours: pz.behaviours ?? null }, bytes: pz.bytes });
    } catch (e) { return json(res, 502, { error: String(e?.message ?? e) }); }
  }
  // THE TRANSLATE BUTTON: the small model on this computer words a reply in another language. It is a translation, not a reading; the log says so.
  if (req.method === "POST" && url.pathname === "/api/translate") {
    try {
      const sent = JSON.parse((await body(req)) || "{}"), text = String(sent.text ?? "").slice(0, 6000), to = String(sent.to ?? "eng");
      const picked = sent.model && !isRemote(String(sent.model)) && (await isInstalled(String(sent.model))) ? String(sent.model) : null;   // a translation is made on this computer and promises nothing leaves it: never the remote model
      const t = await withModel(picked, () => translate(text, to, { keepQuotes: false }));
      weaveOne(log, { cell: "REC·Figure", kind: "translation", addr: `${thread.id}:translation:${Date.now()}`, body: { thread: thread.id, to, of: text, said: t.ok ? t.text : null, by: t.by ?? null, why: t.ok ? null : t.why } });
      return json(res, 200, { ...t, to, name: languageName(to) });
    } catch (e) { return json(res, 500, { ok: false, why: String(e?.message ?? e).slice(0, 200) }); }
  }
  if (req.method === "POST" && url.pathname === "/api/chat") {
    const stream = String(req.headers.accept ?? "").includes("application/x-ndjson");
    try {
      const sent = JSON.parse((await body(req)) || "{}"), text = String(sent.message ?? "").trim();
      if (!text) return json(res, 200, { role: "assistant", text: "" });
      const picked = sent.model ? String(sent.model) : null;
      if (picked && !(await isInstalled(picked))) return json(res, 400, { error: `${picked.slice(0, 60)} is not a model installed on this computer` });
      if (stream) res.writeHead(200, { "content-type": "application/x-ndjson", "cache-control": "no-cache" });
      // `persona` in the message: a path, or null for none. Left out: whatever the thread holds (app.html sets it through /api/persona).
      const remoteFrom = picked && isRemote(picked) ? new Date().toISOString() : null;   // the calls this turn made to the model on OpenCode's computers are reported with the reply: what Gary read, what he struck, what he refused
      const recorded = await recordingPrompts(() => inTurn(async () => {
        if (sent.persona !== undefined && !(await usePersona(sent.persona || null))) throw new Error("that persona is not in the collection");
        const r = await withModel(picked, () => thread.turn(text, { attached: sent.attached === true, mouth: sent.mouth === true, ...(sent.register === "own" || sent.register === "world" ? { register: sent.register } : {}), ...(sent.direct === true && picked ? { direct: true } : {}), onStatus: stream ? (t) => res.write(`${JSON.stringify({ status: t })}\n`) : undefined, onPart: stream ? (t) => res.write(`${JSON.stringify({ part: t })}\n`) : undefined, onDraft: stream ? (d) => res.write(`${JSON.stringify({ draft: d })}\n`) : undefined }));   // the mechanical reply, before the model is asked to word it
        return { r, card: personaCard(), cites: personaCites(r.cites ?? [], r.text) };
      }));
      const { r, card, cites } = recorded.out, prompted = recorded.calls;   // every model call this turn made, exactly as it was sent
      let payload;
      if (r.type === "read") {
        const n = weaveSay(log, thread.id, text, r, r.foreign ? null : thread.engine.S.read?.cast);   // the English cast is not another language's
        payload = { role: "assistant", kind: "read", handled: true, language: r.language ?? "eng", languageName: languageName(r.language ?? "eng"), original: r.original ?? null, spanLanguage: r.spanLanguage ?? null, text: r.text, own: r.own === true, layers: r.layers ?? null, facts: r.facts, referents: r.referents, wrote: n, personaOn: card, thought: r.thought ?? null, taken: r.taken ?? null, acts: r.acts ?? null, voice: r.voice ?? null, model: r.model ?? null, mark: r.mark ?? null };
      } else {
        weaveQuestion(log, r);
        // a sentence a giver supplied (Wikidata, Wikipedia) went into the thread as the giver's: it is written as such, never as the user's
        for (const g of r.introduced ?? []) weaveSay(log, thread.id, g.text, g.read, thread.engine.S.read?.cast, { given: g.source });
        payload = { role: "assistant", kind: r.type, language: r.language ?? "eng", languageName: languageName(r.language ?? "eng"), original: r.original ?? null, spanLanguage: r.spanLanguage ?? null, mode: r.mode ?? "grounded", handled: r.handled, text: r.text, own: r.own === true, layers: r.layers ?? null, evidence: r.evidence ?? [], trace: r.trace ?? [], tools: r.tools ?? [], from: r.from ?? null, gap: r.gap ?? null, persona: r.persona ?? null, thought: r.thought ?? null, cites, personaOn: card, calc: r.calc ?? null, working: r.working ?? null, retry: !!r.research, taken: r.taken ?? null, acts: r.acts ?? null, voice: r.voice ?? null, model: r.model ?? null, mark: r.mark ?? null, ...(r.detail ? { detail: r.detail } : {}) };
      }
      if (prompted.length) payload.prompted = prompted;
      if (remoteFrom) { const calls = (await import("./opencode.mjs")).decisions().filter((d) => d.at >= remoteFrom); payload.remote = { model: REMOTE.label, home: "OpenCode's computers", calls }; }
      if (stream) { res.write(`${JSON.stringify({ reply: payload })}\n`); return res.end(); }
      return json(res, 200, payload);
    } catch (e) {
      const err = { error: String(e?.stack ?? e).slice(0, 400) };
      if (stream && res.headersSent) { res.write(`${JSON.stringify({ reply: err })}\n`); return res.end(); }
      return json(res, 500, err);
    }
  }
  json(res, 404, { error: "not found" });
}).listen(PORT, "127.0.0.1", () => { console.log(`chat on http://127.0.0.1:${PORT} (pharos: ${LOG_DIR}, givers: ${know ? "on" : "off"})`);
  // the models are loaded now, not on the first question (it does not hold the server: it is asked and left)
  if (process.env.FOLD_WARM_GATE !== "0") warmGate().then((w) => console.log(`gate log warm: ${w.name} in ${w.ms} ms (${w.steps.map((s) => `${s.step} ${s.ms}`).join(", ")})`)).catch((e) => console.error("gate log warm:", String(e?.message ?? e).slice(0, 120)));
  warmModels().then((w) => console.log(`models warm: talk ${w.chat?.ms != null ? `${w.chat.ms} ms` : w.chat?.gap ?? "?"}, embed ${w.embed?.ms != null ? `${w.embed.ms} ms` : w.embed?.gap ?? "?"}`)).catch(() => {});
});
