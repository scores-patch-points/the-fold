// The privacy panel: local only, or internet; each outside source on or off; what was asked of the door lately. It decides nothing: the engine's door does.
import { el } from "./disclose.js";
const dialog = document.getElementById("privacy");
const ask = async (body) => { const r = await fetch("/api/privacy", body ? { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) } : undefined); if (!r.ok) throw new Error(`HTTP ${r.status}`); return r.json(); };
const choice = (type, name, checked, title, note, pick, disabled = false) => {
  const label = el("label", "pv-row"), input = el("input"), words = el("span");
  input.type = type; input.name = name; input.checked = checked; input.disabled = disabled; input.onchange = () => pick(input.checked);
  words.append(el("b", "", title), el("small", "", note)); label.append(input, words); return label;
};
function draw(v, failed = "") {
  const set = async (body) => { try { draw(await ask(body)); } catch { draw(v, "That change was not saved."); } };
  const title = el("h2", "", "Privacy"); title.id = "privacyTitle";
  const close = el("button", "pv-close", "Done"); close.type = "button"; close.onclick = () => dialog.close();
  const local = v.mode === "local";
  const asked = el("details"), list = el("ul"); asked.append(el("summary", "", `Asked lately (${v.recent.length})`), list);
  for (const r of v.recent) list.append(el("li", "", `${r.sent ? "sent" : "held back"} · ${r.url.slice(0, 120)}`));
  dialog.replaceChildren(title,
    choice("radio", "mode", local, "Local only", "Nothing from this chat is sent off this computer.", () => set({ mode: "local" })),
    choice("radio", "mode", !local, "Internet", "It may ask the sources switched on below.", () => set({ mode: "internet" })),
    el("h3", "", "Sources"),
    ...v.sources.map((s) => choice("checkbox", s.id, s.on && !local, s.label, `Sends ${s.sends}.`, (on) => set({ source: s.id, on }), local)),
    asked, ...(failed ? [el("p", "pv-failed", failed)] : []), close);
}
document.getElementById("railPrivacy").onclick = async () => {
  try { draw(await ask()); } catch { dialog.replaceChildren(el("p", "", "The engine is not answering.")); }
  dialog.showModal();
};
