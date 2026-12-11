// native/chat/privacy.mjs — THE PRIVACY SETTING, kept in pharos: each change is an entry, the newest holds; each request asked of the door is an entry too.
// Importing this shuts the door to the setting in force. Node processes started afterwards inherit it; other programs (python) are not covered by this door.
import path from "node:path";
import { logDir } from "./log-dir.mjs";
import { pathToFileURL } from "node:url";
import { SOURCES, DEFAULTS, OPT_IN, isOn, install } from "./net-gate.mjs";
import { parseSource, sendsOf, isLocal, MAX_OWN } from "./own-sources.mjs";

const here = new URL(".", import.meta.url).pathname;
const pharosHome = process.env.PHAROS_HOME ? path.resolve(process.env.PHAROS_HOME) : path.resolve(here, "..", "..", "pharos");
const P = await import(pathToFileURL(path.join(pharosHome, "lib", "pharos.mjs")).href);
const dir = logDir();
const h = P.open("fold-privacy", { dir, writer: "khora-chat" });
for (const [name, cell] of [["privacy_setting", "DEF·Figure"], ["outbound", "INS·Figure"], ["phrase_example", "INS·Figure"]]) if (!P.hasKind(h, name)) P.weave(h, { cell: "DEF·Figure", kind: "kind", addr: `kind:${name}`, body: { name, cell } });

const entries = () => P.fold(h, {}).entries;
let now = entries().filter((e) => e.kind === "privacy_setting").at(-1)?.body ?? DEFAULTS;
const recent = entries().filter((e) => e.kind === "outbound").slice(-20).map((e) => e.body);
const pass = () => { process.env.FOLD_NET = JSON.stringify({ mode: now.mode, off: now.off, on: now.on ?? [] }); };
const preload = `--import=${new URL("./net-gate-child.mjs", import.meta.url).href}`;
pass(); if (!String(process.env.NODE_OPTIONS ?? "").includes(preload)) process.env.NODE_OPTIONS = [process.env.NODE_OPTIONS, preload].filter(Boolean).join(" ");

let held = 0;
/** how many requests the door has held back since the start: a reply made while this grew says so */
export const heldBack = () => held;
export const note = (kind, addr, body) => P.weave(h, { cell: kind === "privacy_setting" ? "DEF·Figure" : "INS·Figure", kind, addr, body: { ...body, at: new Date().toISOString() } });
const asked = (r) => { if (!r.sent) held++; recent.push({ ...r, at: new Date().toISOString() }); if (recent.length > 20) recent.shift(); note("outbound", `outbound:${r.host}:${Date.now()}:${Math.random().toString(36).slice(2, 7)}`, r); };
install({ setting: () => now, asked });

const custom = () => now.custom ?? [];
export const view = () => ({ mode: now.mode, sources: SOURCES.map((s) => ({ id: s.id, label: s.label, sends: s.sends, on: isOn(now, s.id), ...(s.optIn ? { optIn: true } : {}) })),
  own: custom().map((s) => ({ id: s.id, label: s.label, address: s.address, kind: s.kind, local: isLocal(s), sends: sendsOf(s), on: !now.off.includes(s.id) })), recent: [...recent].reverse() });
/** change({ mode }), change({ source, on }) (a listed source or a typed one), change({ add: { address, label } }) or change({ remove: id }) -> the view; anything else is refused */
export function change({ mode, source, on, add, remove } = {}) {
  let next = null; const own = custom();
  if (["local", "internet"].includes(mode)) next = { mode, off: now.off, on: now.on ?? [], custom: own };
  else if ((SOURCES.some((s) => s.id === source) || own.some((s) => s.id === source)) && typeof on === "boolean") next = OPT_IN.includes(source)
    ? { mode: now.mode, off: now.off, on: on ? [...new Set([...(now.on ?? []), source])] : (now.on ?? []).filter((x) => x !== source), custom: own }
    : { mode: now.mode, off: on ? now.off.filter((x) => x !== source) : [...new Set([...now.off, source])], on: now.on ?? [], custom: own };
  else if (add) {
    const r = parseSource(add.address, add.label); if (!r.ok) throw new Error(r.why);
    if (own.some((s) => s.id === r.source.id)) throw new Error("that source is already in the list");
    if (own.length >= MAX_OWN) throw new Error(`at most ${MAX_OWN} sources of your own: remove one first`);
    next = { mode: now.mode, off: now.off, on: now.on ?? [], custom: [...own, r.source] };
  } else if (remove && own.some((s) => s.id === remove)) next = { mode: now.mode, off: now.off.filter((x) => x !== remove), on: now.on ?? [], custom: own.filter((s) => s.id !== remove) };
  if (!next) throw new Error("not a privacy setting");
  note("privacy_setting", `privacy:${Date.now()}`, next); now = next; pass(); return view();
}
export const allowed = (id) => now.mode === "internet" && isOn(now, id);
/** the typed sources that are switched on and may be asked right now: a local one (files, a database, a log) sends nothing, so local-only mode does not stop it; a web one needs the internet */
export const own = () => custom().filter((s) => (isLocal(s) ? !now.off.includes(s.id) : allowed(s.id)));
/** THE WEB DOOR (web.mjs): asked before every call of the search sidecar, which is a python program outside this process's fetch wrapper. Same record as a request the wrapper sees: what was asked, whether it went, why not.
 *  `what` is the query or the page address; it is the person's own words, kept in the person's own log like any request's address. -> { ok, why } */
export function web(what, kind = "search", ids = "web") {
  const list = [].concat(ids), refused = list.find((id) => !allowed(id)), label = (id) => SOURCES.find((s) => s.id === id)?.label ?? custom().find((s) => s.id === id)?.label ?? id;
  const ok = !refused, why = ok ? null : now.mode !== "internet" ? "local only: nothing is sent off this computer" : `${label(refused)} is switched off in settings`;
  asked({ url: `web:${kind}:${String(what ?? "").slice(0, 120)}`, host: list.join("+"), source: list.join("+"), sent: ok, why }); return { ok, why };
}
