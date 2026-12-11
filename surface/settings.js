// The settings panel: the sources the chat may look in. The listed ones, switched on or off (they were in Privacy), and the person's OWN: a site, a search address, files, a database or a pharos log, typed in
// and TRIED before they are added. It decides nothing: the engine reads the address, asks the privacy door and shows what came back (chat/own-sources.mjs).
import { el } from "./disclose.js";
const dialog = document.getElementById("settings");
// THE WORKINGS ARE SCAFFOLDING (the owner, 2026-12-10: "consider discourse and these chips as temporary; as we get better results we need to see what's going on"). The reply labels, the source chips and the Discourse panel are
// drawn only to show what the chat is doing; they hang on ONE switch (data-workings on the page, kept in this browser), so they can be hidden today and deleted whole later. "How this was answered" is not one of them.
const WORKINGS = "fold.workings";
const workingsOn = () => { try { return localStorage.getItem(WORKINGS) !== "0"; } catch { return true; } };
const showWorkings = (on) => { document.documentElement.dataset.workings = on ? "on" : "off"; try { localStorage.setItem(WORKINGS, on ? "1" : "0"); } catch { /* this visit only */ } };
document.documentElement.dataset.workings = workingsOn() ? "on" : "off";
const call = async (path, body) => { const r = await fetch(path, body ? { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) } : undefined); const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.error || `HTTP ${r.status}`); return j; };
const KINDS = { site: "site", search: "search address", files: "files", database: "database", pharos: "pharos log" };
const row = (type, checked, title, note, pick, disabled = false) => {
  const label = el("label", "pv-row"), input = el("input"), words = el("span");
  input.type = type; input.checked = checked; input.disabled = disabled; input.onchange = () => pick(input.checked);
  words.append(el("b", "", title), el("small", "", note)); label.append(input, words); return label;
};
let openListed = false, tried = null, draft = { address: "", label: "", q: "what is the capital of france?" }, failed = "";

function show(v) {
  const local = v.mode === "local";
  const set = async (body) => { try { failed = ""; draw(await call("/api/privacy", body)); document.dispatchEvent(new Event("fold:models")); } catch (e) { failed = String(e.message || "That change was not saved."); draw(v); } };   // the model picker is asked again: a remote model appears in it, or goes, with this switch
  const title = el("h2", "", "Settings"); title.id = "settingsTitle";
  const done = el("button", "pv-close", "Done"); done.type = "button"; done.onclick = () => dialog.close();
  const parts = [title, row("checkbox", workingsOn(), "Show the workings", "The label on each reply, the source chips and the Discourse panel: scaffolding for seeing what the chat is doing. “How this was answered” stays either way.", (on) => showWorkings(on))];
  if (local) parts.push(el("p", "pv-note", "Privacy is set to Local only: nothing is sent off this computer, so only your own files, databases and logs are read."));
  // a MODEL on another computer is handed the whole of what a reply is built from, not a short phrase: it is its own section, off until turned on (net-gate.mjs OPT_IN), and never among the lookups
  const optIn = v.sources.filter((x) => x.optIn), plain = v.sources.filter((x) => !x.optIn);
  if (optIn.length) parts.push(el("h3", "", "A model on another computer"), el("p", "st-hint", "Off until you turn it on. Once on, it appears in the model picker marked remote, and only a message you send with it picked goes there: it is handed your message and what the reply is built from. It is never the remembered choice."),
    ...optIn.map((s) => row("checkbox", s.on && !local, s.label, `Sends ${s.sends}.`, (on) => set({ source: s.id, on }), local)));
  const listed = el("details", "st-listed"), on = plain.filter((x) => x.on).length;
  listed.open = openListed; listed.ontoggle = () => { openListed = listed.open; };
  listed.append(el("summary", "", `Listed sources: ${on} of ${plain.length} on`), ...plain.map((s) => row("checkbox", s.on && !local, s.label, `Sends ${s.sends}.`, (on) => set({ source: s.id, on }), local)));
  parts.push(el("h3", "", "Your own sources"), el("p", "st-hint", "Type one to try it. Nothing is added until you press Add."));
  for (const s of v.own) {
    const r = el("div", "st-own"), box = el("input"), text = el("span", "st-text"), x = el("button", "st-x", "×");
    box.type = "checkbox"; box.checked = s.on && (s.local || !local); box.disabled = !s.local && local; box.onchange = () => set({ source: s.id, on: box.checked });
    x.type = "button"; x.title = "Remove this source"; x.setAttribute("aria-label", `Remove ${s.label}`); x.onclick = () => set({ remove: s.id });
    const name = el("b", "", s.label); name.append(el("span", "st-kind", KINDS[s.kind] || s.kind));
    text.append(name, el("span", "st-addr", s.address), el("small", "", `Sends ${s.sends}.`)); r.append(box, text, x); parts.push(r);
  }
  if (!v.own.length) parts.push(el("p", "pv-note", "None yet."));

  const form = el("div", "st-form"), addr = el("input"), name = el("input"), q = el("input"), tryBtn = el("button", "", "Try it"), addBtn = el("button", "st-add", "Add");
  for (const [i, ph, k] of [[addr, "news.example.com   ·   https://site/search?q={q}   ·   ~/notes   ·   ~/data.sqlite   ·   pharos:eodb", "address"], [name, "A name for it (optional)", "label"], [q, "A question to try it with", "q"]]) { i.type = "text"; i.placeholder = ph; i.value = draft[k]; i.autocomplete = "off"; i.spellcheck = false; i.oninput = () => { draft[k] = i.value; }; i.setAttribute("aria-label", ph); }
  tryBtn.type = addBtn.type = "button";
  tryBtn.onclick = async () => { tryBtn.disabled = true; tryBtn.textContent = "Trying…"; try { tried = await call("/api/sources/try", { address: draft.address, label: draft.label, q: draft.q }); } catch (e) { tried = { ok: false, gap: "error", why: String(e.message) }; } failed = ""; draw(v); };
  addBtn.onclick = async () => { try { failed = ""; const nv = await call("/api/privacy", { add: { address: draft.address, label: draft.label } }); draft.address = ""; draft.label = ""; tried = null; draw(nv); } catch (e) { failed = String(e.message || "That could not be added."); draw(v); } };
  const btns = el("div", "st-btns"); btns.append(tryBtn, addBtn); form.append(addr, name, q, btns); parts.push(form);
  if (tried) {
    const g = el("div", "st-got");
    if (tried.source) g.append(el("b", "", `${tried.source.label} · ${KINDS[tried.source.kind] || tried.source.kind}`), el("small", "", `Asked: “${tried.question}”. Sends ${tried.source.sends}.`));
    if (tried.pages?.length) { const ol = el("ol"); for (const p of tried.pages) { const li = el("li"); li.append(el("span", "st-t", p.title || p.url), el("small", "", p.url), document.createTextNode(p.excerpt)); ol.append(li); } g.append(ol); if (tried.scanned) g.append(el("small", "", `${tried.scanned} read.`)); }
    else g.append(el("p", "st-gap", `Nothing came back${tried.gap ? `: ${tried.gap.gap ?? tried.gap}${tried.gap.why ? ` — ${tried.gap.why}` : tried.why ? ` — ${tried.why}` : ""}` : tried.why ? `: ${tried.why}` : "."}`));
    if (tried.pages?.length && tried.gap) g.append(el("small", "st-gap", `${tried.gap.gap}: ${tried.gap.why ?? ""}`));
    parts.push(g);
  } else {
    const k = el("ul", "st-kinds"); for (const t of ["a site: news.example.com — the web search narrowed to it", "a search address with {q}: any database with an HTTP door (JSON or HTML)", "files: ~/notes — the text files under a folder, read on this computer", "a database: ~/data.sqlite — every table, read-only", "a pharos log: pharos:eodb — its entries, read-only"]) k.append(el("li", "", t)); parts.push(k);
  }
  parts.push(listed);
  if (failed) parts.push(el("p", "pv-failed", failed));
  dialog.replaceChildren(...parts, done);
}
const draw = (v) => show(v);
document.getElementById("railSettings").onclick = async () => { try { draw(await call("/api/privacy")); } catch { dialog.replaceChildren(el("p", "", "The engine is not answering.")); } dialog.showModal(); };
