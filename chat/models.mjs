// native/chat/models.mjs — WHICH LOCAL MODEL IS TALKING (the owner, 2026-12-08: "let the person pick different models"). One place asks the local
// service what is installed and which of those can write text; a message may name one of them, and everything that calls a model for that message
// asks here, so the pick holds through the whole turn. Nothing here sends anything off the computer.
//   env: FOLD_MOUTH (the model when the message names none; unset: no model), FOLD_MOUTH_URL (default the local ollama)
import { AsyncLocalStorage } from "node:async_hooks";

export const serviceUrl = () => process.env.FOLD_MOUTH_URL || "http://127.0.0.1:11434";
const turn = new AsyncLocalStorage();

/** the model for the turn being answered: the one the message named, else FOLD_MOUTH, else null */
export const modelName = () => turn.getStore() ?? process.env.FOLD_MOUTH ?? null;
/** run fn with this model as the turn's own; null leaves the default */
export const withModel = (name, fn) => (name ? turn.run(name, fn) : fn());

let held = null, heldAt = 0;
/** → { models: [{ name, size }], default, gap } : the installed models that can write text (an embedding model cannot). Asked again after a minute. */
export async function listModels({ fresh = false } = {}) {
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
export async function chat(messages, { temperature = 0.4, maxTokens = 220, seed = 7, timeout = 90_000, model = modelName(), onText = null, format = null } = {}) {
  if (!model) throw new Error("no local model is set up (FOLD_MOUTH)");
  const r = await fetch(`${serviceUrl()}/api/chat`, { method: "POST", signal: AbortSignal.timeout(timeout), body: JSON.stringify({ model, messages, stream: !!onText, keep_alive: "30m", ...(format ? { format } : {}), options: { temperature, num_predict: maxTokens, seed } }) });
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
