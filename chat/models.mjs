// native/chat/models.mjs — WHICH LOCAL MODEL IS TALKING (the owner, 2026-12-08: "let the person pick different models"). One place asks the local
// service what is installed and which of those can write text; a message may name one of them, and everything that calls a model for that message
// asks here, so the pick holds through the whole turn. Nothing here sends anything off the computer.
//   env: FOLD_MOUTH (the model when the message names none; unset: no model), FOLD_MOUTH_URL (default the local ollama)
// ONE EXCEPTION, named and limited (the owner, 2026-12-11): a message may name the one model on OpenCode's computers (remote-model.mjs, behind Gary's door and the privacy door, opencode.mjs). It is listed ONLY while the
// person has switched the "opencode" source on, and a call that needs a decoder (`format`) is never sent to it: the local model does that.
import { AsyncLocalStorage } from "node:async_hooks";
import { REMOTE, isRemote } from "./remote-model.mjs";
export { REMOTE, isRemote };

export const serviceUrl = () => process.env.FOLD_MOUTH_URL || "http://127.0.0.1:11434";
const turn = new AsyncLocalStorage();

/** the model for the turn being answered: the one the message named, else FOLD_MOUTH, else null */
export const modelName = () => turn.getStore() ?? process.env.FOLD_MOUTH ?? null;
/** run fn with this model as the turn's own; null leaves the default */
export const withModel = (name, fn) => (name ? turn.run(name, fn) : fn());
/** run fn with NO model at all, whatever FOLD_MOUTH says: modelName() is "" for everything inside, so nothing that asks "is there a model" finds one. The chat then answers from its record alone (the mechanical layer). */
export const withoutModel = (fn) => turn.run("", fn);

let held = null, heldAt = 0;
/** → { models: [{ name, size, remote?, label? }], default, gap } : the installed models that can write text (an embedding model cannot), and the one remote model while it is on offer. */
export async function listModels({ fresh = false } = {}) {
  const base = await localModels({ fresh });
  const remote = await remoteOnOffer();
  return remote ? { ...base, models: [...base.models, remote] } : base;
}
/** the remote model's entry while the person has switched OpenCode on and opencode lists it; null otherwise (never throws: an unavailable remote is simply not offered) */
async function remoteOnOffer() {
  if (process.env.FOLD_REMOTE === "0") return null;
  try { const O = await import("./opencode.mjs"); const a = await O.available(); return a.ok ? { name: REMOTE.name, size: null, remote: true, label: REMOTE.label } : null; } catch { return null; }
}
async function localModels({ fresh = false } = {}) {
  if (!fresh && held && Date.now() - heldAt < 60_000) return held;
  const fall = process.env.FOLD_MOUTH || null;
  try {
    const tags = (await (await fetch(`${serviceUrl()}/api/tags`, { signal: AbortSignal.timeout(5000) })).json()).models ?? [];
    const models = [];
    for (const m of tags) {
      const shown = await (await fetch(`${serviceUrl()}/api/show`, { method: "POST", signal: AbortSignal.timeout(5000), body: JSON.stringify({ model: m.name }) })).json();
      if ((shown.capabilities ?? []).includes("completion")) models.push({ name: m.name, size: shown.details?.parameter_size ?? null });
    }
    held = { models: models.sort((a, b) => a.name.localeCompare(b.name)), default: fall, gap: models.length ? null : "no installed model can write text: pull one with ollama" };
  } catch (e) { held = { models: [], default: fall, gap: `the local model service did not answer at ${serviceUrl()}: ${String(e?.message ?? e).slice(0, 80)}` }; }
  heldAt = Date.now(); return held;
}
/** → true when the name is one the list holds (a message can never name anything else) */
export async function isInstalled(name) { return (await listModels()).models.some((m) => m.name === name); }

/** chat(messages, options) → the model's text. The one call the chat makes for talk; the caller checks what comes back. */
// DECLARED LATENCY BUDGETS (a resource bound, with the measurement that set it; never a line on what is true). The model's calls on a small local model took 0.4 to 1.8 s warm and 2.8 s for the first after a load
// (2026-12-09, gemma2:2b). `nominate`: a model that steers a choice (which article, which sentence, what a message wants) is waited for this long, and past it the MECHANICAL choice stands (what the marks and the
// source give without a model). `prosify`: the model that words a reply is waited for this long, and past it the mechanical reply, already on the screen as a draft, is the reply.
// The model gives a second, slower hand, never the only one. FOLD_BUDGET_NOMINATE_MS and FOLD_BUDGET_PROSIFY_MS change them.
// chat: the time a person who PICKED a model waits for it before the chat's own reply stands. Measured 2026-12-11 on the remote model: 1.7 to 4.9 s for a sentence or two, 21.4 s for a reasoning answer, so a minute.
export const BUDGET = Object.freeze({ nominate: Number(process.env.FOLD_BUDGET_NOMINATE_MS) || 5000, prosify: Number(process.env.FOLD_BUDGET_PROSIFY_MS) || 12000, chat: Number(process.env.FOLD_BUDGET_CHAT_MS) || 60000 });
export const TIMED_OUT = Symbol("timed_out");
/** within(ms, promise) → the promise's value, or TIMED_OUT if it is not there in time (the promise itself is left to finish and is ignored) */
export function within(ms, promise) { let t; return Promise.race([Promise.resolve(promise), new Promise((ok) => { t = setTimeout(() => ok(TIMED_OUT), ms); })]).finally(() => clearTimeout(t)); }

/** warm(): load the talking model and the embedder into the service now, so the first question after a start (or after the model has left memory) does not pay for loading them (measured 2026-12-09: 2.8 s for the first
 *  call). One token each; a service that is not there is a typed gap in the result, never an error. -> { chat, embed } with the milliseconds or a gap */
export async function warm({ embedder = process.env.FOLD_EYE_EMBED ?? "nomic-embed-text" } = {}) {
  const model = modelName(), out = { chat: model ? null : { gap: "no_model" }, embed: null };
  const timed = async (f) => { const t0 = Date.now(); try { await f(); return { ms: Date.now() - t0 }; } catch (e) { return { gap: "unreachable", why: String(e?.message ?? e).slice(0, 80) }; } };
  await Promise.all([
    model ? timed(() => chat([{ role: "user", content: "Hello." }], { maxTokens: 1, timeout: 60_000 })).then((r) => { out.chat = r; }) : null,
    timed(async () => { const r = await fetch(`${serviceUrl()}/api/embed`, { method: "POST", signal: AbortSignal.timeout(60_000), body: JSON.stringify({ model: embedder, input: ["search_query: hello"], keep_alive: "30m" }) }); if (!r.ok) throw new Error(`HTTP ${r.status}`); }).then((r) => { out.embed = r; }),
  ]);
  return out;
}

// EVERY MODEL CALL OF A TURN IS RECORDED, with what was sent exactly (the owner, 2026-12-11: "we need to see precisely what was prompted"). `recordingPrompts(fn)` runs a turn and hands back the calls it made: for each one the model, where
// it ran, the messages as they were handed to the call, for the remote model the exact string that went out (after Gary struck what he strikes), what Gary read, and what came back or why it did not. The screen shows them
// verbatim under the reply. Nothing is summarised and nothing is left out but length: a content over CAP characters is cut and says so.
const recorder = new AsyncLocalStorage(), CAP = 40_000;
const clip = (t) => { const x = String(t ?? ""); return x.length > CAP ? { text: x.slice(0, CAP), cut: x.length - CAP } : { text: x }; };
/** → { out, calls } : fn's own result, and the model calls it made */
export async function recordingPrompts(fn) { const calls = []; const out = await recorder.run(calls, fn); return { out, calls }; }

export async function chat(messages, o = {}) {
  const model = o.model === undefined ? modelName() : o.model, sink = recorder.getStore();
  const actual = isRemote(model) && o.format ? process.env.FOLD_MOUTH || null : model;   // a call that needs a decoder goes to the local model (below): that is the model it is recorded under
  const entry = sink ? { at: new Date().toISOString(), model: actual, where: isRemote(actual) ? "OpenCode's computers" : "this computer", options: { temperature: o.temperature ?? 0.4, maxTokens: o.maxTokens ?? 220, seed: o.seed ?? 7 }, schema: !!o.format,
    messages: (Array.isArray(messages) ? messages : []).map((m) => ({ role: m?.role, ...(() => { const c = clip(m?.content); return { content: c.text, ...(c.cut ? { cut: c.cut } : {}) }; })() })) } : null;
  if (entry) sink.push(entry);
  try { const text = await callModel(messages, { ...o, model, entry }); if (entry) { const c = clip(text); entry.reply = c.text; if (c.cut) entry.replyCut = c.cut; } return text; }
  catch (e) { if (entry) entry.error = String(e?.message ?? e).slice(0, 400); throw e; }
}

async function callModel(messages, { temperature = 0.4, maxTokens = 220, seed = 7, timeout = 90_000, model = modelName(), onText = null, format = null, signal = null, entry = null } = {}) {
  if (isRemote(model)) {
    // a decoder-constrained call (a schema in `format`) is the LOCAL model's job: the remote one is only ever asked for words, behind Gary's door and the privacy door
    if (!format) { const O = await import("./opencode.mjs"); const text = await O.generate(messages, { maxTokens, timeout, signal, entry }); if (onText) onText(text, text); return text; }
    model = process.env.FOLD_MOUTH || null;
  }
  if (!model) throw new Error("no local model is set up (FOLD_MOUTH)");
  const r = await fetch(`${serviceUrl()}/api/chat`, { method: "POST", signal: signal ? AbortSignal.any([AbortSignal.timeout(timeout), signal]) : AbortSignal.timeout(timeout), body: JSON.stringify({ model, messages, stream: !!onText, keep_alive: "30m", ...(format ? { format } : {}), options: { temperature, num_predict: maxTokens, seed } }) });
  if (!onText) { const j = await r.json(); if (j.error) throw new Error(String(j.error).slice(0, 160)); return String(j.message?.content ?? "").trim(); }
  const reader = r.body.getReader(), dec = new TextDecoder(); let buf = "", all = "";
  for (;;) {
    const { value, done } = await reader.read(); if (done) break;
    buf += dec.decode(value, { stream: true });
    for (let i = buf.indexOf("\n"); i >= 0; i = buf.indexOf("\n")) {
      const line = buf.slice(0, i); buf = buf.slice(i + 1); if (!line.trim()) continue;
      const j = JSON.parse(line); if (j.error) throw new Error(String(j.error).slice(0, 160));
      const piece = j.message?.content ?? ""; if (piece) { all += piece; onText(piece, all); }
    }
  }
  return all.trim();
}
