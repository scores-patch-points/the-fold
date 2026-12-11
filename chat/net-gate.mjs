// native/chat/net-gate.mjs — THE ONE DOOR OUT. Every request this process makes goes through fetch; fetch is wrapped here, and a request to anywhere but this
// computer goes only if the person's privacy setting allows its source. LOCAL mode sends nothing. A host no source below declares is refused in either mode.
// A redirect is followed hop by hop, each hop asked again. (owner 2026-12-04: "a mode that queries the internet, and one that is truly local")
export const SOURCES = Object.freeze([
  { id: "wikidata", label: "Wikidata", sends: "names and relations you ask about", hosts: ["www.wikidata.org", "query.wikidata.org"] },
  { id: "wikipedia", label: "Wikipedia", sends: "names and topics from your question", hosts: [".wikipedia.org"] },
  { id: "wiktionary", label: "Wiktionary", sends: "single words and short phrases", hosts: [".wiktionary.org"] },
  { id: "github", label: "GitHub", sends: "which persona you pick; code and word-table searches", hosts: ["github.com", "api.github.com", "raw.githubusercontent.com"] },
  { id: "archive", label: "Internet Archive", sends: "only a short phrase", hosts: ["be-api.us.archive.org"] },
  { id: "loc", label: "Library of Congress newspapers", sends: "only a short phrase, behind a reply", hosts: ["www.loc.gov", "tile.loc.gov"] },
  { id: "ecampus", label: "eCampusOntario Open Library", sends: "only the topic words of a textbook question", hosts: ["platform.ecampusontario.ca"] },
  { id: "encyclopedia", label: "Encyclopedia.com", sends: "the name of what your question is about", hosts: ["www.encyclopedia.com"] },
  { id: "medlineplus", label: "MedlinePlus (US National Library of Medicine)", sends: "the topic of a health question", hosts: ["wsearch.nlm.nih.gov"] },
  { id: "sep", label: "Stanford Encyclopedia of Philosophy", sends: "the topic of a philosophy question", hosts: ["plato.stanford.edu"] },
  // the web, through the search sidecar (web.mjs). The sidecar is a python program on this computer, so this door's fetch wrapper cannot see what it sends: web.mjs asks the door before every call (privacy.mjs `web`),
  // and `hosts` is empty because no request of THIS process goes to these engines.
  { id: "web", label: "The web (DuckDuckGo, Bing, Brave, Yahoo and the pages they find)", sends: "the words of your question, and the address of each page read", hosts: [] },
  // a MODEL on someone else's computer (opencode.mjs). Unlike the sources above, which are asked a short phrase, this one is handed the whole prompt: your message, the sentences you told me that the reply rests on, a source's quoted text, the persona's prompt.
  // The call is made by the opencode program, outside this process's fetch wrapper, so opencode.mjs asks the door before every call (privacy.mjs `web`), as the search sidecar does.
  { id: "opencode", label: "OpenCode (DeepSeek V4.1 Flash, a model on OpenCode's computers)", sends: "everything a reply is built from: your message, what you told me that it rests on, the text of a source it quotes", hosts: [], optIn: true },
]);
export const DEFAULTS = Object.freeze({ mode: "internet", off: [], on: [] });
/** a source that leaves the computer with the whole of a conversation's material is OFF until the person turns it ON (the others are on until turned off) */
export const OPT_IN = Object.freeze(SOURCES.filter((s) => s.optIn).map((s) => s.id));
export const isOn = (setting, id) => (OPT_IN.includes(id) ? (setting?.on ?? []).includes(id) : !(setting?.off ?? []).includes(id));
const LOOPBACK = new Set(["localhost", "127.0.0.1", "[::1]", "::1"]);

export const sourceOf = (host) => SOURCES.find((s) => s.hosts.some((h) => (h.startsWith(".") ? host.endsWith(h) : host === h))) ?? null;
/** decide(setting, url) -> { local } | { ok, source, why } */
export function decide(setting, url) {
  const u = new URL(url); if (!["http:", "https:"].includes(u.protocol) || LOOPBACK.has(u.hostname) || u.hostname.endsWith(".localhost")) return { local: true, ok: true };
  const s = sourceOf(u.hostname);
  if (setting?.mode !== "internet") return { ok: false, source: s?.id ?? null, why: "local only: nothing is sent off this computer" };
  if (!s) return { ok: false, source: null, why: `${u.hostname} is not a declared source` };
  if (!isOn(setting, s.id)) return { ok: false, source: s.id, why: `${s.label} is switched off in privacy settings` };
  return { ok: true, source: s.id, why: null };
}

/** install({ setting: () => ({ mode, off }), asked(record) }) — wraps globalThis.fetch once. A setting that cannot be read counts as local. */
export function install({ setting, asked = () => {} }) {
  if (globalThis.fetch.foldGate) return;
  const real = globalThis.fetch;
  const gated = async (input, init = {}) => {
    const request = typeof input === "string" || input instanceof URL ? null : input;
    let url = String(request ? request.url : input);
    const method = String(init.method ?? request?.method ?? "GET").toUpperCase(), wanted = init.redirect ?? request?.redirect ?? "follow";
    for (let hop = 0; ; hop++) {
      let now; try { now = setting(); } catch { now = { mode: "local" }; }
      const v = decide(now, url);
      if (!v.local) { try { asked({ url, host: new URL(url).hostname, source: v.source, sent: v.ok, why: v.why }); } catch { /* the record never opens or shuts the door */ } }
      if (!v.ok) { const e = new Error(v.why); e.code = "FOLD_PRIVACY"; throw e; }
      const r = await real(hop ? url : input, v.local ? init : { ...init, redirect: "manual" });
      const to = !v.local && r.status >= 300 && r.status < 400 ? r.headers.get("location") : null;
      if (!to || wanted === "manual") return r;
      if (wanted === "error" || hop >= 5 || !["GET", "HEAD"].includes(method)) throw new Error("redirect not followed");
      url = new URL(to, url).href;
    }
  };
  gated.foldGate = true; globalThis.fetch = gated;
}
