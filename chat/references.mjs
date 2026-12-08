// references.mjs — WHERE A WORLD QUESTION IS LOOKED UP BESIDES WIKIPEDIA (the owner, 2026-12-08: "we need routes besides wikipedia, including
// encyclopedia.com and stuff"). Each reference has its own switch in the privacy setting (net-gate.mjs), is asked only for a topic name, and what it gives
// is quoted under its own name. The health and philosophy references are asked only when the question is of that kind, so less is sent out.
// Pages read: Encyclopedia.com's own topic addresses (its robot rules allow them), MedlinePlus's published search service, and the Stanford
// Encyclopedia's entry pages. English, except MedlinePlus, which also answers in Spanish.
//   TYPED GAP: Encyclopedia.com and the Stanford Encyclopedia are found only by a topic's own name; nothing searches inside them.

const UA = "fold-chat/1.0 (local reading tool)";
const CACHE = new Map(), TTL = 15 * 60e3;

export async function fetchText(url, ms = 8000) {
  const hit = CACHE.get(url); if (hit && Date.now() - hit.at < TTL) return hit.text;
  const r = await fetch(url, { headers: { "user-agent": UA, accept: "text/html,application/xml" }, signal: AbortSignal.timeout(ms) });
  if (r.status === 404) return null;
  if (!r.ok) throw Object.assign(new Error(`HTTP ${r.status}`), { rate: r.status === 429 });
  const text = await r.text(); CACHE.set(url, { at: Date.now(), text }); return text;
}

// ---- markup, not language: tags off, the few entities these pages use turned back
const ENTITIES = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", ndash: "–", mdash: "—", rsquo: "’", lsquo: "‘", rdquo: "”", ldquo: "“", eacute: "é" };
export const unescape = (s) => String(s).replace(/&(#x?[0-9a-fA-F]+|[a-zA-Z]+);/g, (m, e) => (e[0] === "#" ? String.fromCodePoint(e[1] === "x" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10)) : ENTITIES[e] ?? m));   // regex-ok: HTML entities
export const bare = (html) => unescape(String(html).replace(/<(script|style|sup)\b[\s\S]*?<\/\1>/gi, "").replace(/<[^>]+>/g, " ")).split(" ").filter(Boolean).join(" ").split(" ,").join(",").split(" .").join(".");   // regex-ok: HTML tags
const paragraphs = (html, keep = 3) => (String(html).match(/<p\b[^>]*>[\s\S]*?<\/p>/gi) ?? []).map(bare).filter((t) => t.length > 80).slice(0, keep);   // regex-ok: HTML paragraphs

const slugs = (topics, join, lower) => [...new Set(topics.filter(Boolean).map((t) => String(t).split(" ").filter(Boolean).join(join)).map((s) => (lower ? s.toLowerCase() : s)))].slice(0, 2);

async function encyclopedia(topics, getText) {
  for (const s of slugs(topics, "_", false)) {
    const url = `https://www.encyclopedia.com/topic/${encodeURIComponent(s)}.aspx`;
    const html = await getText(url); if (!html) continue;
    const title = bare(/<h1[^>]*class="[^"]*doctitle[^"]*"[^>]*>([\s\S]*?)<\/h1>/i.exec(html)?.[1] ?? "");   // regex-ok: HTML heading
    if (!title) continue;
    const body = html.slice(html.indexOf("doctitle")), text = paragraphs(body).join(" ");
    if (text) return [{ source: "Encyclopedia.com", title, url, text }];
  }
  return [];
}

async function medlineplus(topics, getText, lang) {
  const db = lang === "es" ? "healthTopicsSpanish" : "healthTopics";
  for (const t of topics.filter(Boolean).slice(0, 2)) {
    const xml = await getText(`https://wsearch.nlm.nih.gov/ws/query?${new URLSearchParams({ db, term: t, retmax: "2" })}`); if (!xml) continue;
    const out = [...xml.matchAll(/<document\b[^>]*url="([^"]+)"[^>]*>([\s\S]*?)<\/document>/g)].map(([, url, doc]) => {   // regex-ok: XML elements
      const part = (name) => new RegExp(`<content name="${name}">([\\s\\S]*?)</content>`).exec(doc)?.[1] ?? "";   // regex-ok: XML elements
      return { source: "MedlinePlus", title: bare(unescape(part("title"))), url: unescape(url), text: paragraphs(unescape(part("FullSummary"))).join(" ") };
    }).filter((p) => p.title && p.text);
    if (out.length) return out.slice(0, 2);
  }
  return [];
}

async function stanford(topics, getText) {
  for (const s of slugs(topics, "-", true)) {
    const url = `https://plato.stanford.edu/entries/${encodeURIComponent(s)}/`;
    const html = await getText(url); if (!html) continue;
    const title = bare(/<h1[^>]*>([\s\S]*?)<\/h1>/i.exec(html)?.[1] ?? ""), from = html.indexOf('id="preamble"');   // regex-ok: HTML heading
    const text = from >= 0 ? paragraphs(html.slice(from)).join(" ") : "";
    if (title && text) return [{ source: "Stanford Encyclopedia of Philosophy", title, url, text }];
  }
  return [];
}

/** otherPages({ topics, kind: "health" | "philosophy" | "general", lang, getText }) -> pages [{ source, title, url, text }]; a reference that fails or is switched off gives none */
export async function otherPages({ topics, kind = "general", lang = "en", getText = fetchText }) {
  const asked = [lang === "en" ? encyclopedia(topics, getText) : null, kind === "health" && ["en", "es"].includes(lang) ? medlineplus(topics, getText, lang) : null, kind === "philosophy" && lang === "en" ? stanford(topics, getText) : null].filter(Boolean);
  return (await Promise.allSettled(asked)).flatMap((r) => (r.status === "fulfilled" ? r.value : []));
}
