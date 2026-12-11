// The Fold's screen. It reads nothing and decides nothing: a message goes to the engine (/api/chat) and what comes back is drawn.
// Every string from the engine or a giver is set as text, never as markup.
import { disclosure, el } from "./disclose.js";
import { labelOf, sourcesOf } from "./givers.js";
import { fillChoices, askAgain, personaLine, titleOf } from "./personas.js";
const $ = (id) => document.getElementById(id);

// ---- the chats this browser has seen. The engine holds ONE conversation; only that one can be continued, the others are kept to read.
const STORE = "fold:chats", MAX_CHATS = 40, MAX_TEXT = 39000;   // the engine takes a message up to 40,000 bytes
const load = () => { try { return JSON.parse(localStorage.getItem(STORE)) ?? []; } catch { return []; } };
let chats = load(), shown = null, live = null, engineId = null, busy = false;
const save = () => { try { localStorage.setItem(STORE, JSON.stringify(chats.slice(0, MAX_CHATS))); } catch { /* kept for this visit only */ } };

const toast = (text) => { const t = $("toast"); t.textContent = text; t.classList.add("show"); setTimeout(() => t.classList.remove("show"), 2400); };

// ---- a translation is one tap away when the language changes, or when the words quoted back were said in another one
function translator(r, into) {
  const box = el("div", "taken"), go = el("button", "act", `Translate to ${into.name}`), out = el("div", "answer"), by = el("div", "asked-as");
  go.type = "button"; out.hidden = true; out.dir = "auto"; by.hidden = true;
  // an answer can be one word: the sentence it came from is translated with it
  const said = [r.text, ...(r.spanLanguage ? (r.cites ?? []).map((c) => c.quote).filter((x) => x && !r.text.includes(x)) : [])].join("\n");
  go.onclick = async () => {
    if (!out.hidden) { out.hidden = by.hidden = true; go.textContent = `Translate to ${into.name}`; return; }
    go.disabled = true; let t;
    // the chat's own English wording is kept with the reply, so going back to English needs no model
    if (into.code === "eng" && r.original && !r.spanLanguage) t = { ok: true, text: r.original };
    else try { t = await (await fetch("/api/translate", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ text: said, to: into.code }) })).json(); } catch { t = { ok: false, why: "the engine did not answer" }; }
    go.disabled = false; out.textContent = t.ok ? t.text : `No translation: ${t.why}`; out.hidden = false; go.textContent = "Hide translation";
    by.textContent = t.by ? "A machine translation by the small model on this computer." : ""; by.hidden = !t.by;
  };
  box.append(go, out, by);
  return box;
}

// ---- one message
function message(m, i = 0, chat = null) {
  const on = m.role === "user" ? null : m.reply?.personaOn;   // the persona that was on when this reply was made
  const wrap = el("div", `msg ${m.role}`), av = el("div", "av", m.role === "user" ? "You" : on ? titleOf(on)[0] : "F"), body = el("div", "body");
  if (on) av.title = `Persona: ${titleOf(on)} (a simulation)`;
  wrap.append(av, body);
  if (m.role === "user") { const said = el("div", "ubub", m.text); said.dir = "auto"; body.append(said); if (m.as) body.append(el("div", "asked-as", `as ${titleOf(m.as)}`)); return wrap; }
  const r = m.reply, asked = chat?.messages.slice(0, i).findLast((x) => x.role === "user");
  if (on) body.append(personaLine(on));
  // WHAT KIND OF REPLY THIS IS, in a word, above its words (Computed · Quoted · Your notes · You told me · Model's own words · I don't know · The chat's own words)
  { const tag = r.error ? null : labelOf(r, sourcesOf(r, { question: asked && !asked.file ? asked.text : null, history: chat ? chat.messages.slice(0, i) : [] }));
    if (tag) { const pill = el("div", `rlabel rl-${tag.kind}`); pill.setAttribute("role", "note"); pill.append(el("b", "", tag.tag), ...(tag.detail ? [el("span", "", ` · ${tag.detail}`)] : [])); body.append(pill); } }
  if (r.calc) {
    const card = el("div", "calc"); card.setAttribute("role", "note");
    card.append(el("span", "calc-expr", r.calc.expression), el("span", "calc-val", `= ${r.calc.value}`));
    body.append(card);
  } else { const a = el("div", "answer",   // every reply is drawn one way: whether it could answer is said in its words, not by a second style
       r.error ? "Something went wrong reading that." : r.text); a.dir = "auto"; body.append(a); }
  if (chat && !r.error && r.text) {
    const before = chat.messages.slice(0, i).findLast((x) => x.role !== "user")?.reply, mine = r.language ?? "eng", was = before?.language ?? "eng";
    const into = r.spanLanguage && r.spanLanguage !== mine ? { code: mine, name: r.languageName ?? "English" } : was !== mine ? { code: was, name: before?.languageName ?? "English" } : null;
    if (into) body.append(translator(r, into));
  }
  // whose words these are, when they are the model's own: said under the reply, every time
  if (r.mark && !r.error) { const note = el("div", "model-mark", r.mark); note.setAttribute("role", "note"); body.append(note); }
  if (r.taken) body.append(el("div", "taken", r.taken));
  // THE OTHER BINDING (holographic identity): where the same name stands for something in the other standpoint, it is shown beside the answer, separate, with its source; choosing it is the person's own act
  for (const alt of (r.layers?.eot?.alternatives ?? [])) {
    if (!asked || asked.file || r.error) break;
    const box = el("div", "alt"), say = alt.status === "found" ? `Also in ${alt.register === "own" ? "your own sources" : "the world"}, from ${alt.source}: “${alt.quote}”` : `${alt.register === "world" ? "The web and Wikipedia weren't" : "Your other sources weren't"} asked, ${alt.why}.`;
    const pick = el("button", "alt-use", alt.status === "found" ? "Use this one" : `Ask ${alt.register === "world" ? "the world" : "my sources"} instead`); pick.type = "button";
    pick.onclick = () => send(asked.text, null, { register: alt.register });
    box.append(el("span", "alt-text", say), pick); body.append(box);
  }
  // a persona that was chosen and not applied is said, never passed over
  if (asked?.as && !on && !r.error) body.append(el("div", "taken", `You asked as ${titleOf(asked.as)}, but the running engine did not apply it. Restart The Fold.`));
  if (chat) {
    const history = chat.messages.slice(0, i), question = asked && !asked.file ? asked.text : null;   // an attached file is kept as its name only: its name is not what was said
    body.append(...disclosure({ m, reply: r, question, history, thread: chat.thread }));
  }
  const actions = el("div", "actions");
  const copy = el("button", "act", "Copy"); copy.type = "button"; copy.onclick = () => navigator.clipboard?.writeText(r.text ?? "").then(() => toast("Copied"), () => toast("Could not copy"));
  actions.append(copy);
  if (asked && !asked.file && r.kind !== "read" && !r.error && chat === live) actions.append(askAgain(on, (path) => send(asked.text, null, { persona: path })));
  if (r.retry && !r.handled) { const again = el("button", "act", "Try again"); again.type = "button"; again.onclick = () => send("/research", null, { persona: asked?.as ?? null }); actions.append(again); }
  body.append(actions);
  return wrap;
}
// a drawn message is kept, so what the reader has opened stays open when the next message is drawn
const nodes = new WeakMap();
const nodeOf = (m, i, chat) => { let n = nodes.get(m); if (!n) { n = message(m, i, chat); nodes.set(m, n); } return n; };

// ---- the screen
function drawList() {
  const q = $("chatSearch").value.trim().toLowerCase();
  $("chats").replaceChildren(...chats.filter((c) => !q || c.messages.some((m) => String(m.text ?? m.reply?.text ?? "").toLowerCase().includes(q))).map((c) => {
    const b = el("button", `chat${c === shown ? " on" : ""}`); b.type = "button"; b.append(el("span", "ct", c.title)); b.onclick = () => { open(c); closeNav(); }; return b;
  }));
}
function draw() {
  const empty = !shown?.messages.length, closed = !!shown && shown !== live;
  $("welcome").hidden = !empty; $("thread").hidden = empty;
  $("topChat").hidden = empty; $("topChat").textContent = empty ? "" : shown.title;
  $("threadCol").replaceChildren(...(shown?.messages ?? []).map((m, i) => nodeOf(m, i, shown)));
  $("closedNote").hidden = !closed; $("composer").hidden = closed;
  // an empty chat holds the composer in the middle, under the greeting; a conversation holds it at the foot
  const wrap = $("composerWrap"), home = empty ? $("welcome") : $("footer").parentNode;
  if (wrap.parentNode !== home) { if (empty) home.append(wrap); else home.insertBefore(wrap, $("footer")); }
  drawList(); bottom();
}
const bottom = () => { const t = $("thread"); t.scrollTop = t.scrollHeight; };
const open = (c) => { shown = c; draw(); };

async function state() {
  try {
    const s = await (await fetch("/api/state")).json();
    engineId = s.id;
    $("footer").hidden = true;   // the foot of the page says something only when the engine does not answer
    return s;
  } catch { $("fText").textContent = "the engine is not answering"; $("footer").hidden = false; return null; }
}

async function newChat() {
  if (busy) return toast("Still answering the last message");
  try { engineId = (await (await fetch("/api/new", { method: "POST" })).json()).id; } catch { return toast("The engine is not answering"); }
  live = null; shown = null; draw(); closeNav(); $("input").focus();
}

// ---- WHICH MODEL A MESSAGE GOES TO. The default model (the engine's own) leaves the chat as it always was: the chat answers from what it knows and that model words the answer. Any OTHER model the person picks is sent the
// message STRAIGHT (found 2026-12-11: "when i select a model it doesnt seem to send to that model and it reverts to gemma"): it speaks, the chat hands it what it has worked out as information. The choice stays until the person
// changes it, is remembered for next time, and is shown on the composer: a model on another computer says so there, because every message then leaves this computer.
const MODEL = "fold:model";
let remoteNames = new Set(), defaultModel = null, labelOf_ = new Map();   // the models the engine says are on another computer; the engine's own default; the name each is shown under
const isDirect = (m = $("model").value) => !!m && m !== defaultModel;
const isRemote_ = (m = $("model").value) => remoteNames.has(m);
/** the composer says where the next message goes: nothing for the default; the model's name for a direct one; and, for a remote one, that it leaves this computer */
function showVia() {
  const m = $("model").value, remote = isRemote_(m), direct = isDirect(m);
  $("model").classList.toggle("on", direct); $("model").classList.toggle("remote", remote);
  if ($("persona").value) return;   // a persona's own placeholder stands
  $("input").placeholder = remote ? `Ask ${labelOf_.get(m) ?? m} directly (a model on another computer: each message leaves this computer)` : direct ? `Ask ${labelOf_.get(m) ?? m} directly` : "Message the fold";
}
async function fillModels() {
  const box = $("model"), now = box.value;
  try {
    const s = await (await fetch("/api/models")).json(), names = (s.models ?? []).map((m) => m.name);
    let kept = null; try { kept = localStorage.getItem(MODEL); } catch { /* this visit only */ }
    remoteNames = new Set((s.models ?? []).filter((m) => m.remote).map((m) => m.name)); defaultModel = s.default ?? null; labelOf_ = new Map((s.models ?? []).map((m) => [m.name, m.label ?? m.name]));
    box.replaceChildren(...(s.models ?? []).map((m) => {
      const o = el("option", "", m.remote ? `${m.label ?? m.name} · remote` : m.name === s.default ? m.name : `${m.name} · direct`); o.value = m.name;
      o.title = m.remote ? "On OpenCode's computers. The message goes straight to it, and what a reply is built from (your message, what you told me, a source's text) leaves this computer" : m.name === s.default ? `${m.size ? `${m.size} parameters. ` : ""}The chat answers from what it knows and this model words it` : `${m.size ? `${m.size} parameters. ` : ""}The message goes straight to this model`;
      return o;
    }));
    // what is picked stays picked: the choice in the box now, else the one kept for next time, else the engine's default. A model that is no longer offered (the remote one, switched off) falls back to the default.
    const pick = [now, kept, s.default].find((n) => n && names.includes(n));
    if (pick) box.value = pick;
    box.hidden = !names.length; showVia();
  } catch { box.hidden = true; }
}
document.addEventListener("fold:models", () => { fillModels(); });
$("model").onchange = () => { try { localStorage.setItem(MODEL, $("model").value); } catch { /* this visit only */ } showVia(); $("input").focus(); };

/** the engine streams what it is doing, then each sentence as it passes its check, then the whole reply */
async function ask(text, persona, onStatus, onPart, attached = false, onDraft = () => {}, register = null, model = $("model").value) {   // `direct`: the model was picked, so the message goes straight to it
  const res = await fetch("/api/chat", { method: "POST", headers: { "content-type": "application/json", accept: "application/x-ndjson" }, body: JSON.stringify({ message: text, persona, ...(model ? { model } : {}), ...(isDirect(model) ? { direct: true } : {}), ...(attached ? { attached: true } : {}), ...(register ? { register } : {}) }) });
  if (!(res.headers.get("content-type") ?? "").includes("ndjson")) return res.json();
  const reader = res.body.getReader(), dec = new TextDecoder(); let buf = "", reply = null;
  for (;;) {
    const { value, done } = await reader.read(); if (done) break;
    buf += dec.decode(value, { stream: true });
    for (let i = buf.indexOf("\n"); i >= 0; i = buf.indexOf("\n")) {
      const line = buf.slice(0, i); buf = buf.slice(i + 1); if (!line) continue;
      const m = JSON.parse(line); if (m.status) onStatus(m.status); if (m.draft) onDraft(m.draft); if (m.part) onPart(m.part); if (m.reply) reply = m.reply;
    }
  }
  return reply ?? { error: "no reply" };
}

// MESSAGES TYPED WHILE A REPLY IS ON ITS WAY are kept, shown, and sent in turn: nothing a person sends is dropped.
const waiting = [];   // { text, label, persona }
function drawWaiting() {
  const box = $("waiting"); box.hidden = !waiting.length;
  box.replaceChildren(...(!waiting.length ? [] : [el("p", "waiting-head", "Still answering. Waiting to be sent next:"), ...waiting.map((w, i) => {
    const row = el("div", "waiting-row"), edit = el("button", "act", "Take back"); edit.type = "button";
    edit.onclick = () => { waiting.splice(i, 1); drawWaiting(); putBack(w); };
    row.append(el("span", "waiting-text", `“${w.label ?? w.text}”${w.persona ? ` as ${titleOf(w.persona)}` : ""}${remoteNames.has(w.model) ? " · remote model" : ""}`), edit);
    return row;
  })]));
}
/** a message that was not sent goes back into the box, after anything already typed there */
function putBack(w) {
  if (w.label) return toast("The file was not sent. Attach it again.");
  const box = $("input"); box.value = box.value.trim() ? `${box.value}\n${w.text}` : w.text; if (w.persona && !$("persona").value) { $("persona").value = w.persona; showAs(); } grow(); box.focus();
}
const sending = (on) => { busy = on; const b = $("send"); b.title = on ? "Send after the current answer" : "Send"; b.setAttribute("aria-label", b.title); };

/** send(text, label?, { persona, queued }): persona is this message's own; without one given, the composer's choice is used */
async function send(raw, label = null, { persona, queued = false, register = null, model } = {}) {
  const text = String(raw ?? "").trim(); if (!text) return;
  if (!queued && shown && shown !== live) return toast("This chat is closed. Start a new one.");
  const typed = $("input").value.trim() === text, as = persona === undefined ? $("persona").value || null : persona, via = model === undefined ? $("model").value || null : model;   // the model, like the persona, is this message's own once it is sent
  // only what came out of the box is cleared from it, and the persona chosen for it is used up
  const used = () => { if (typed) { $("input").value = ""; grow(); } if (persona === undefined) { $("persona").value = ""; showAs(); } };
  if (busy) { waiting.push({ text, label, persona: as, model: via }); used(); return drawWaiting(); }   // the list above the box says so
  sending(true);
  if (!live) { live = { thread: engineId, title: (label ?? text).slice(0, 60), messages: [] }; chats.unshift(live); }
  const chat = live; if (!queued) shown = chat;
  chat.messages.push({ role: "user", text: label ?? text, ...(label ? { file: true } : {}), ...(as ? { as } : {}) }); used(); draw(); save();
  const wait = message({ role: "assistant", reply: { text: as ? `Reading ${titleOf(as)}’s prompt…` : "Reading…", handled: true } }); wait.querySelector(".answer").className = "working"; wait.querySelector(".actions").remove();
  if (shown === chat) { $("threadCol").append(wait); bottom(); }
  let reply;
  const parts = [], line = wait.querySelector(".working");
  const onStatus = (s) => { if (!parts.length) line.textContent = s; $("stage").textContent = s; };
  const onPart = (p) => { parts.push(p); line.className = "answer"; line.dir = "auto"; line.textContent = parts.join(" "); if (shown === chat) bottom(); };
  // THE MECHANICAL REPLY comes first, drawn as a draft; the model's words (parts) or the final reply replace it. A reply that is the same words simply stops being a draft.
  const onDraft = (d) => { if (parts.length || !d?.text) return; line.className = "answer draft"; line.dir = "auto"; line.textContent = d.text; $("stage").textContent = "Putting it in words…"; if (shown === chat) bottom(); };
  try { reply = await ask(text, as, onStatus, onPart, !!label, onDraft, register, via); }
  catch { reply = { error: "unreachable", text: "I could not reach the engine." }; }
  chat.messages.push({ role: "assistant", reply }); save();
  sending(false); wait.remove();
  if (shown === chat) draw();
  if (waiting.length && reply.error) { for (const w of waiting.splice(0)) putBack(w); drawWaiting(); return toast("Not sent: the last message failed. Yours is back in the box."); }
  if (waiting.length) { const next = waiting.shift(); drawWaiting(); return send(next.text, next.label, { persona: next.persona, queued: true, model: next.model }); }
  $("input").focus();
}

// ---- wiring
fillChoices($("persona"), "No persona");
/** the box says who this one message will be answered as */
function showAs() { const p = $("persona").value; $("persona").classList.toggle("on", !!p); if (p) $("input").placeholder = `Ask ${titleOf(p)} (this message only; simulated)`; else showVia(); }
$("persona").onchange = () => { showAs(); $("input").focus(); };
const grow = () => { const m = $("input"); m.style.height = "auto"; m.style.height = `${Math.min(m.scrollHeight, 180)}px`; };
const closeNav = () => { $("app").classList.remove("nav-open"); $("topMenu").setAttribute("aria-expanded", "false"); };
$("composer").addEventListener("submit", (e) => { e.preventDefault(); send($("input").value); });
$("input").addEventListener("keydown", (e) => { if (e.key === "Enter" && !e.shiftKey && !e.isComposing) { e.preventDefault(); send($("input").value); } });
$("input").addEventListener("input", grow);
$("attach").onclick = () => $("file").click();
$("file").onchange = async () => {
  const f = $("file").files[0]; $("file").value = ""; if (!f) return;
  if (f.size > MAX_TEXT) return toast("That file is too long to read in one message (about 39 KB at most)");
  send(await f.text(), `Read this file: ${f.name}`);
};
for (const id of ["sideNewChat", "topNew", "closedNew"]) $(id).onclick = newChat;
$("topMenu").onclick = () => { $("app").classList.add("nav-open"); $("topMenu").setAttribute("aria-expanded", "true"); };
$("scrim").onclick = closeNav;
const toggleSide = () => { if ($("app").classList.contains("nav-open")) return closeNav(); const hidden = $("side").classList.toggle("hide"); $("railToggle").classList.toggle("on", !hidden); };
$("railToggle").onclick = toggleSide; $("sideCollapse").onclick = toggleSide;
$("railSearch").onclick = () => { $("side").classList.remove("hide"); $("chatSearch").focus(); };
$("chatSearch").addEventListener("input", drawList);
$("railTheme").onclick = () => { const t = document.documentElement.dataset.theme === "dark" ? "light" : "dark"; document.documentElement.dataset.theme = t; try { localStorage.setItem("fold-chat:theme", t); } catch { /* this visit only */ } };

await state();
fillModels();
live = chats.find((c) => c.thread === engineId) ?? null; shown = live; draw(); $("input").focus();
