// native/chat/privacy.mjs — THE PRIVACY SETTING, kept in pharos: each change is an entry, the newest holds; each request asked of the door is an entry too.
// Importing this shuts the door to the setting in force. Node processes started afterwards inherit it; other programs (python) are not covered by this door.
import path from "node:path";
import os from "node:os";
import { pathToFileURL } from "node:url";
import { SOURCES, DEFAULTS, install } from "./net-gate.mjs";

const here = new URL(".", import.meta.url).pathname;
const pharosHome = process.env.PHAROS_HOME ? path.resolve(process.env.PHAROS_HOME) : path.resolve(here, "..", "..", "..", "pharos");
const P = await import(pathToFileURL(path.join(pharosHome, "lib", "pharos.mjs")).href);
const dir = process.env.CHAT_PHAROS_DIR || path.join(os.homedir(), ".pharos", "fold-demo");
const h = P.open("fold-privacy", { dir, writer: "khora-chat" });
for (const [name, cell] of [["privacy_setting", "DEF·Figure"], ["outbound", "INS·Figure"], ["phrase_example", "INS·Figure"]]) if (!P.hasKind(h, name)) P.weave(h, { cell: "DEF·Figure", kind: "kind", addr: `kind:${name}`, body: { name, cell } });

const entries = () => P.fold(h, {}).entries;
let now = entries().filter((e) => e.kind === "privacy_setting").at(-1)?.body ?? DEFAULTS;
const recent = entries().filter((e) => e.kind === "outbound").slice(-20).map((e) => e.body);
const pass = () => { process.env.FOLD_NET = JSON.stringify({ mode: now.mode, off: now.off }); };
const preload = `--import=${new URL("./net-gate-child.mjs", import.meta.url).href}`;
pass(); if (!String(process.env.NODE_OPTIONS ?? "").includes(preload)) process.env.NODE_OPTIONS = [process.env.NODE_OPTIONS, preload].filter(Boolean).join(" ");

let held = 0;
/** how many requests the door has held back since the start: a reply made while this grew says so */
export const heldBack = () => held;
export const note = (kind, addr, body) => P.weave(h, { cell: kind === "privacy_setting" ? "DEF·Figure" : "INS·Figure", kind, addr, body: { ...body, at: new Date().toISOString() } });
install({ setting: () => now, asked: (r) => { if (!r.sent) held++; recent.push({ ...r, at: new Date().toISOString() }); if (recent.length > 20) recent.shift(); note("outbound", `outbound:${r.host}:${Date.now()}:${Math.random().toString(36).slice(2, 7)}`, r); } });

export const view = () => ({ mode: now.mode, sources: SOURCES.map((s) => ({ id: s.id, label: s.label, sends: s.sends, on: !now.off.includes(s.id) })), recent: [...recent].reverse() });
/** change({ mode }) or change({ source, on }) -> the view; anything else is refused */
export function change({ mode, source, on } = {}) {
  let next = null;
  if (["local", "internet"].includes(mode)) next = { mode, off: now.off };
  else if (SOURCES.some((s) => s.id === source) && typeof on === "boolean") next = { mode: now.mode, off: on ? now.off.filter((x) => x !== source) : [...new Set([...now.off, source])] };
  if (!next) throw new Error("not a privacy setting");
  note("privacy_setting", `privacy:${Date.now()}`, next); now = next; pass(); return view();
}
export const allowed = (id) => now.mode === "internet" && !now.off.includes(id);
