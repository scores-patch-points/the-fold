// native/chat/opencode.mjs — A MODEL ON OPENCODE'S COMPUTERS, behind TWO DOORS. Nothing here is imported until a message names the remote model (models.mjs asks for it lazily).
//
// THE TRANSPORT. The person's own `opencode` program, asked for one stateless generation: `opencode api POST /api/experimental/generate/text` (OpenAPI operation experimental.generate.text,
// "Run one stateless model generation using the server's base configuration"). It uses the person's own login, so no key is read, stored or passed here (found 2026-12-11: the gateway's public key is
// rate-limited, and a key scraped from opencode's auth store would be a credential this chat has no business holding). It is NOT `opencode run`: that starts opencode's coding agent, which wraps the
// prompt in its own system prompt and brings its tools, and what the mouth is handed is Gary's to decide, not an agent runtime's.
//
// DOOR 1, PRIVACY (privacy.mjs `web`): the call is made by another program, outside this process's fetch wrapper, so the door is asked before EVERY call, as the search sidecar's is. The source "opencode"
// is OFF until the person turns it on (net-gate.mjs OPT_IN). A refusal is an error with code FOLD_PRIVACY and nothing is sent.
//
// DOOR 2, GARY (fold-chat-gary.js makeDoor: Zenodotus organs/gary.js with the firewall and Kondo): the owner's archon for PROMPTING. `hand` strikes every address before the prompt leaves (no-address),
// reads the rules (no-json-ask and no-oracle-mode REFUSE; no-apparatus, information-not-prohibition, nothing-twice, fits-the-window, question-last FLAG) and says what it found. A REFUSE is not sent. Gary changes only the input
// and never a word of what comes back (P186). What is recorded of each call is the rules, their severities and counts, never the prompt's own text (garyDecision).
//
// THE SHAPE OF WHAT IS SENT. The operation takes ONE string, so the messages are put in Gary's order into it: the system text, then the earlier exchange (labelled), then THE PERSON'S OWN MESSAGE LAST, verbatim, with
// nothing after it (question-last).
//
// WHAT IT CANNOT DO, and is not asked to: stream (the whole answer comes back once; `onText` is called once with it), and decode against a schema (`format`). A call that carries a `format` is a decoder's job (Gary:
// "JSON is the DECODER's job, never the prompt's"), so models.mjs hands those to the local model; this one is only ever asked for words.
import { execFile, execFileSync } from "node:child_process";
import { REMOTE } from "./remote-model.mjs";

const BIN = () => process.env.FOLD_OPENCODE || "opencode";
const calls = [];   // the rules and counts of each call (never the text), newest last, the last 50

/** ARG_MAX on this machine is the resource bound on a prompt: the prompt travels as one argument of the opencode program. Half of it, in characters, leaves room for the environment. */
let argLimit = null;
const promptLimit = () => argLimit ??= (() => { try { return Math.floor(Number(execFileSync("getconf", ["ARG_MAX"], { encoding: "utf8" })) / 2) || 100_000; } catch { return 100_000; } })();

let doorMade = null;
const garyDoor = async () => {
  if (doorMade) return doorMade;
  const G = await import("../fold-chat-gary.js");
  G.noteWindows([{ id: REMOTE.name, ctx: REMOTE.window }]);
  return (doorMade = G.makeDoor());
};

/** the messages in Gary's order as the one string the operation takes: system text, the earlier exchange labelled, the person's own message last and verbatim */
export function flatten(messages) {
  const list = (Array.isArray(messages) ? messages : []).filter((m) => m && String(m.content ?? "").trim());
  const system = list.filter((m) => m.role === "system").map((m) => String(m.content).trim());
  const turns = list.filter((m) => m.role !== "system");
  const last = turns.at(-1)?.role === "user" ? turns.at(-1) : null, earlier = last ? turns.slice(0, -1) : turns;
  const said = earlier.map((m) => `${m.role === "assistant" ? "Assistant" : "Person"}: ${String(m.content).trim()}`);
  return [...system, ...(said.length ? [said.join("\n")] : []), ...(last ? [String(last.content)] : [])].join("\n\n");
}

const typed = (code, message, extra = {}) => Object.assign(new Error(message), { code, ...extra });
const privacy = async () => (await import("./privacy.mjs"));

/** ask the background service for its model registry and its listing: that is what loads the models it will then accept */
const warmService = () => new Promise((done) => execFile(BIN(), ["api", "GET", "/api/model"], { timeout: 20_000, maxBuffer: 8 << 20 }, () => execFile(BIN(), ["models"], { timeout: 20_000, maxBuffer: 4 << 20 }, () => done())));
let seen = null, seenAt = 0;
const listing = () => new Promise((done) => execFile(BIN(), ["models"], { timeout: 20_000, maxBuffer: 4 << 20 }, (err, out) => done({ err, lines: String(out ?? "").split("\n").map((l) => l.trim()).filter(Boolean) })));
/** → { ok, why }: the opencode program is there and lists the one remote model. A listing that comes back EMPTY is the background service still starting (seen 2026-12-11: the first listing of a cold service was empty, the next held 167 lines), not an answer that the model is missing, so it is asked once more
 *  and, if still empty, said so; a failure is remembered for seconds, a success for a minute. (Does not ask the privacy door: nothing is sent.) */
export async function installed() {
  const fresh = Date.now() - seenAt;
  if (seen?.ok && fresh < 600_000) return seen;       // a success is trusted for ten minutes (the listing is slow when the machine is busy, and a model that vanished from the picker looked like "it reverts to gemma")
  if (seen && !seen.ok && fresh < 5_000) return seen;
  let r = await listing();
  if (!r.err && !r.lines.length) { await new Promise((t) => setTimeout(t, 1500)); r = await listing(); }
  const next = r.err ? { ok: false, why: r.err.code === "ENOENT" ? "the opencode program is not installed (set FOLD_OPENCODE to its path)" : `opencode did not list its models: ${String(r.err.message).slice(0, 80)}`, transient: r.err.code !== "ENOENT" }
    : !r.lines.length ? { ok: false, why: "opencode listed no models (its background service may still be starting)", transient: true }
    : r.lines.includes(REMOTE.name) ? { ok: true, why: null } : { ok: false, why: `opencode does not list ${REMOTE.name} for this login` };
  // a listing that FAILED or came back EMPTY is not an answer that the model is gone: the last good answer stands, and it is asked again in half a minute. Only a listing that held models and lacked this one replaces it.
  if (!next.ok && next.transient && seen?.ok) { seenAt = Date.now() - 600_000 + 30_000; return seen; }
  seen = next; seenAt = Date.now(); return seen;
}

/** for tests: make the remembered answer older by `ms` (so the next call lists again) */
export const _ageInstalled = (ms) => { seenAt -= ms; };

/** is the remote model on offer right now: the person switched it on (and the setting allows the internet), and opencode lists it */
export async function available() {
  const P = await privacy();
  if (!P.allowed("opencode")) return { ok: false, why: "OpenCode is switched off in privacy settings" };
  return installed();
}

/** the decisions Gary made on the calls so far (rules, severities, counts), newest last */
export const decisions = () => calls.slice();

/** generate(messages, { maxTokens, timeout, signal }) → the model's text. Throws an Error with a `code`: FOLD_PRIVACY, GARY_REFUSED, PROMPT_TOO_LONG, OPENCODE_* (the program's own typed errors), TIMEOUT. */
export async function generate(messages, { maxTokens = 0, timeout = 90_000, signal = null, entry: rec = null } = {}) {
  const P = await privacy(), door = await garyDoor();
  const lastUser = [...(messages ?? [])].reverse().find((m) => m?.role === "user")?.content ?? null;
  // GARY FIRST: what is handed, in what order, and what never enters. A REFUSE is not sent, and the door's own note says which rule.
  const read = door.hand(messages, { model: REMOTE.name, maxTokens, material: undefined, question: lastUser, kind: "opencode", record: false });
  const entry = { at: new Date().toISOString(), model: REMOTE.name, tokens: read.tokens, estimated: read.estimated, window: read.window, struckChars: read.struck, findings: read.findings.map((f) => ({ rule: f.rule, severity: f.severity })), gaps: [...new Set(read.gaps.map((g) => g.type))], refused: read.refused.map((f) => f.rule) };
  calls.push(entry); if (calls.length > 50) calls.shift();
  if (rec) rec.gary = { findings: entry.findings, gaps: entry.gaps, refused: entry.refused, struckChars: entry.struckChars, tokens: entry.tokens, window: entry.window };   // what Gary read, shown beside the prompt
  if (read.refused.length) throw typed("GARY_REFUSED", `Gary refused the prompt (${read.refused.map((f) => f.rule).join(", ")}): ${read.refused.map((f) => f.detail).join("; ").slice(0, 200)}`, { rules: entry.refused });
  const prompt = flatten(read.messages);
  if (!prompt.trim()) throw typed("GARY_REFUSED", "nothing to send", { rules: [] });
  if (prompt.length > promptLimit()) throw typed("PROMPT_TOO_LONG", `the prompt (${prompt.length} characters) does not fit the one argument the opencode program takes (${promptLimit()}); Gary's fits-the-window rule did not know this limit`);
  // THE PRIVACY DOOR second, so a refusal records what Gary read and what the person's setting kept in. `what` is the size, never the text.
  const door2 = P.web(`opencode:${REMOTE.name} ${prompt.length} characters`, "model", "opencode");
  if (!door2.ok) throw typed("FOLD_PRIVACY", door2.why);
  if (rec) { rec.sent = prompt.length > 40_000 ? prompt.slice(0, 40_000) : prompt; rec.chars = prompt.length; if (prompt.length > 40_000) rec.sentCut = prompt.length - 40_000; }   // the exact string handed to the opencode program
  const t0 = Date.now();
  const body = JSON.stringify({ prompt, model: { id: REMOTE.id, providerID: REMOTE.provider } });
  const once = async () => {
    const out = await new Promise((done, fail) => execFile(BIN(), ["api", "POST", "/api/experimental/generate/text", "-H", "content-type: application/json", "-d", body],
      { timeout, maxBuffer: 16 << 20, ...(signal ? { signal } : {}) }, (err, stdout) => {
        if (err && !String(stdout ?? "").trim()) return fail(err.killed || err.code === "ABORT_ERR" ? typed("TIMEOUT", `opencode did not answer in ${timeout} ms`) : err);
        done(String(stdout));
      }));
    const line = out.split("\n").find((l) => l.trim().startsWith("{"));
    try { return JSON.parse(line); } catch { throw typed("OPENCODE_UNREADABLE", `opencode's answer was not JSON: ${out.slice(0, 120)}`); }
  };
  // "Model not found" from a model that its own listing holds is the background service not having loaded its models yet (found 2026-12-11: the owner's first message to DeepSeek was answered with it, the same call a minute later was
  // not; the service's registry was empty, then full). Asking the service for its registry and its listing loads it, and the call is made again, up to twice: only then is it an answer.
  let j = await once();
  for (let tries = 0; j?._tag === "ModelNotFoundError" && tries < 2; tries++) { await warmService(); await new Promise((t) => setTimeout(t, 1500)); j = await once(); }
  entry.ms = Date.now() - t0;
  if (j?.data?.text != null) { entry.chars = j.data.text.length; return String(j.data.text).trim(); }
  const tag = j?._tag ?? "error";
  throw typed(`OPENCODE_${String(j?.reason ?? tag).toUpperCase()}`, `${tag}${j?.reason ? ` (${j.reason})` : ""}: ${String(j?.message ?? "").slice(0, 160)}`, { retryAfterMs: j?.retryAfterMs ?? null });
}
