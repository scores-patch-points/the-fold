// fold-chat-longform.js — the agent's two open-ended lanes, for asks the block kit has no plan for.
//   ESSAY   read what is about the subject → choose sentences heading by heading, in the source's order → have the model tell
//           them a few at a time → referee every sentence it writes → set down in the source's words whatever it did not carry.
//           The model writes sentences; it never names a source, and it plans nothing (fold-chat-sections.js).
//   EXTRACT a URL → the page's own tables, lists, links and structured data, parsed by the app (no model), with
//           CSV / JSON to download. Works from this machine's own fetch (extension / bridge) or the page text.
import * as web from "./fold-chat-web.js";
import { cutText } from "./fold-chat-cut.js";
import { DEFAULT_VARIANT, contentOf, shareOf, groupsOf, writeParagraph } from "./fold-chat-sections.js";

const STOP = new Set("about after also been before being between both could does each from have into more most much only other over such than that their them then there these they this those through very were what when where which while will with would your".split(" "));
export const words = (s) => (String(s).toLowerCase().match(/[\p{L}\p{N}]{4,}/gu) || []).filter((w) => !STOP.has(w));
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const one = (s) => String(s ?? "").replace(/\s+/g, " ").trim();
const URL_RE = /https?:\/\/[^\s<>"']+/i;

/** "essay" | "extract" | null — declared words, nothing guessed. */
export function longKind(ask) {
  const q = String(ask || "");
  if (URL_RE.test(q) && /\b(parse|extract|scrape|pull|table|list|csv|json|data|prices?|links?|headlines?|read|get|collect|structure)\b/i.test(q)) return "extract";
  if (/\b(write|draft|compose|produce|make|create)\b/i.test(q) && /\b(essay|article|paper|long[- ]?form|blog post|analysis|write-?up|research)\b/i.test(q)) return "essay";
  return null;
}
export const urlOf = (ask) => { let u = (URL_RE.exec(String(ask || "")) || [null])[0]; if (!u) return null; u = u.replace(/[.,;:!?]+$/, ""); while (u.endsWith(")") && (u.match(/\(/g) || []).length < (u.match(/\)/g) || []).length) u = u.slice(0, -1); return u; };

// The subject is what follows "about / on / regarding / covering"; a length said before or after it is not part of it. English.
const ABOUT = new Set(["about", "on", "regarding", "covering"]);
const PIECE = new Set(["essay", "article", "paper", "analysis", "write-up", "writeup", "piece", "post"]);
const isCount = (w) => { const h = String(w ?? "").split("-")[0]; return h.length > 0 && [...h].every((c) => (c >= "0" && c <= "9") || c === ",") && [...h].some((c) => c >= "0" && c <= "9"); };
const lengthAt = (w, i) => isCount(w[i]) && (String(w[i].split("-")[1] ?? "").toLowerCase().startsWith("word") || String(w[i + 1] ?? "").toLowerCase().startsWith("word"));
export function topicOf(ask) {
  const said = one(String(ask || "").replace(urlOf(ask) || "", ""));
  let w = said.split(" ").filter(Boolean);
  const at = w.findIndex((x, i) => ABOUT.has(x.toLowerCase()) && !isCount(w[i + 1]));
  if (at >= 0 && at < w.length - 1) w = w.slice(at + 1);
  else {
    w = said.replace(/^(please\s+)?(write|draft|compose|make|create|produce)\s+(me\s+)?(an?|the)?\s*/i, "").split(" ").filter(Boolean);
    while (w.length && PIECE.has(w.at(-1).toLowerCase())) w.pop();
  }
  const n = w.findIndex((_, i) => lengthAt(w, i));
  if (n > 0) { w = w.slice(0, n); while (w.length && ["in", "of", "about", "around", "roughly"].includes(w.at(-1).toLowerCase())) w.pop(); }
  let t = w.join(" ");
  while (t && ".?!,;:".includes(t.at(-1))) t = t.slice(0, -1);
  return t || said;
}

/* ============================ ESSAY ============================ */
// The paragraphs are written by fold-chat-sections.js: sentences in their source's order, a few at a time, each reply refereed, and
// whatever the model did not carry set down in the source's own words. This file finds the sources, chooses what goes in, and renders.
const sentencesOf = (t) => cutText(one(t)).map((s) => s.trim()).filter((s) => s.length >= 40 && s.length <= 380 && !/cookie|subscribe|sign up|javascript|©|all rights|click here/i.test(s));
const overlap = (a, bSet) => { let n = 0; for (const w of a) if (bSet.has(w)) n++; return n; };

/** Words asked for. The defaults, the floor and the ceiling are product choices, typed in, not measured. */
export const LENGTH = Object.freeze({ plain: 500, long: 1200, section: 150, least: 150, most: 5000 });
export function wordsAsked(ask) {
  const q = String(ask || ""); const w = /(\d[\d,]{2,5})\s*(?:-|\s)?words?/i.exec(q), s = /(\d{1,2})\s*(?:sections|parts|chapters|paragraphs)/i.exec(q);
  const n = w ? +w[1].replace(/,/g, "") : s ? +s[1] * LENGTH.section : /\b(long|longer|in[- ]depth|detailed|thorough|comprehensive|extensive)\b/i.test(q) ? LENGTH.long : LENGTH.plain;
  return Math.max(LENGTH.least, Math.min(LENGTH.most, n));
}
/** Sentences taken from one heading in one round, and how much of a sentence may already be said before it is left out. Typed in. */
export const RUN = 3, REPEAT = 0.8;

/** A Wikipedia article as plain text, its own "== headings ==" kept. Any other address: null. */
export async function readArticle(url, { signal = null, fetchImpl = fetch } = {}) {
  let u; try { u = new URL(url); } catch { return null; }
  if (!u.hostname.endsWith(".wikipedia.org") || !u.pathname.startsWith("/wiki/")) return null;
  const title = decodeURIComponent(u.pathname.slice(6)).split("_").join(" ");
  try {
    const r = await fetchImpl(`https://${u.hostname}/w/api.php?action=query&prop=extracts&explaintext=1&redirects=1&format=json&origin=*&titles=${encodeURIComponent(title)}`, { signal, credentials: "omit" });
    const j = await r.json();
    return Object.values(j?.query?.pages || {})[0]?.extract || null;
  } catch (e) { if (signal?.aborted) throw e; return null; }
}
/** The encyclopedia is asked for every essay, whatever the open web does. It throws when it does not answer, so the lane can say so. */
export async function encyclopedia(topic, { fetchImpl = fetch } = {}) {
  return (await web.search("wikipedia", topic, 0, { fetchImpl })).results.slice(0, 5).map((h) => ({ title: h.title, url: h.url }));
}
/** The pages ABOUT the topic: first the one whose title the topic holds, then those whose title holds that one's. A "(qualified)"
 *  title is another thing of the same name, so it never joins. */
export function aboutTopic(topic, pages) {
  const t = new Set(contentOf(topic));
  const named = (p) => contentOf(String(p.title).split("(")[0]);
  const inTopic = (p) => { const c = named(p); return c.length && c.every((x) => t.has(x)) && !String(p.title).includes("(") ? c.length : 0; };
  const first = [...pages].sort((a, b) => inTopic(b) - inTopic(a))[0];
  if (!first) return [];
  const lead = named(first);
  return [first, ...pages.filter((p) => p !== first && !String(p.title).includes("(") && lead.every((x) => contentOf(p.title).includes(x)))];
}
// English Wikipedia's closing sections (its layout guide puts them last): lists of works and links, never prose. A layout rule of
// that one source, typed in; another language's headings are not known here.
const APPENDIX = new Set(["see also", "notes", "footnotes", "references", "citations", "bibliography", "sources", "works cited", "further reading", "external links"]);
/** An article as headed paragraphs of whole sentences: `h` is the nearest heading, `top` the section it sits in. */
export function paragraphsOf(text, first = "Overview") {
  let h = first, top = first; const out = [];
  for (const line of String(text ?? "").split("\n").map(one).filter(Boolean)) {
    if (line.startsWith("==")) {
      const name = line.split("=").join("").trim();
      if (!name) continue;
      if (!line.startsWith("===")) { if (APPENDIX.has(name.toLowerCase())) break; top = name; }
      h = name; continue;
    }
    // the plain-text export drops a pronunciation and leaves "(; " behind
    const sentences = sentencesOf(line.split("(; ").join("(")).filter((s) => ".!?\"”)".includes(s.at(-1)));
    if (sentences.length) out.push({ h, top, sentences });
  }
  return out;
}

/** The part of the sources an ask points at: the words it adds to the article's own title ("the HISTORY of the Suez Canal"), where a
 *  heading says them. Returns the indices of the opening and that part, or null when no heading does. */
export function partAsked(facts, topic, title) {
  const own = new Set(contentOf(title));
  const asked = contentOf(topic).filter((x) => !own.has(x));
  if (!asked.length) return null;
  const hit = facts.map((f) => contentOf(`${f.top ?? ""} ${f.h ?? ""}`).some((x) => asked.includes(x)));
  return hit.some(Boolean) ? new Set(facts.map((_, i) => i).filter((i) => hit[i] || facts[i].top === "Overview")) : null;
}

/**
 * Which sentences go in: the openings of the headings, RUN at a time and round by round, until the asked length is reached. When there
 * are more headings than the length can hold, headings are taken evenly across the article. A sentence already said (REPEAT) is left.
 * Returns indices into `facts`, in the sources' order.
 */
export function choose(facts, wanted, used = new Set(), only = null) {
  const said = [...used].map((i) => new Set(contentOf(facts[i]?.text)));
  const heads = new Map();
  facts.forEach((f, i) => { if (!used.has(i) && (!only || only.has(i))) { if (!heads.has(f.h)) heads.set(f.h, []); heads.get(f.h).push(i); } });
  const all = [...heads.values()];
  if (!all.length) return [];
  const each = facts.reduce((n, f) => n + f.text.split(" ").length, 0) / facts.length;
  const fit = Math.max(1, Math.ceil(wanted / each / RUN));
  const lists = all.length <= fit ? all : Array.from({ length: fit }, (_, k) => all[Math.floor((k * all.length) / fit)]);
  const take = []; let n = 0;
  const round = (queues) => {
    let moved = false;
    for (const q of queues) {
      let got = 0;
      while (n < wanted && got < RUN && q.at < q.list.length) {
        const i = q.list[q.at++]; moved = true;
        if (said.some((s) => shareOf(facts[i].text, s) > REPEAT)) continue;
        said.push(new Set(contentOf(facts[i].text))); take.push(i); n += facts[i].text.split(" ").length; got++;
      }
    }
    return moved;
  };
  const first = lists.map((list) => ({ list, at: 0 }));
  while (n < wanted && round(first));
  const rest = all.filter((l) => !lists.includes(l)).map((list) => ({ list, at: 0 }));
  while (n < wanted && round(rest));
  return take.sort((a, b) => a - b);
}

const usedOf = (doc) => new Set(doc.sections.flatMap((s) => s.sentences.flatMap((x) => x.refs)).map((r) => r - 1));
const tally = (doc) => { const all = doc.sections.flatMap((s) => s.sentences); return { all: all.length, quoted: all.filter((x) => x.quoted).length, words: all.reduce((n, x) => n + x.text.split(" ").length, 0) }; };
const parasOf = (s) => s.sentences.reduce((out, x) => { if (!out.length || out.at(-1)[0].para !== x.para) out.push([x]); else out.at(-1).push(x); return out; }, []);
const numberer = () => { const order = []; return { order, num: (si) => { let k = order.indexOf(si); if (k < 0) { order.push(si); k = order.length - 1; } return k + 1; } }; };

function renderEssay(doc) {
  const { order, num } = numberer();
  // a sentence of the model's carries, on hover, the source sentences it was written from, so any claim can be checked in place
  const from = (x) => x.refs.map((r) => doc.facts[r - 1].text).join(" ");
  const sentence = (x) => `${x.quoted ? `<span class=q title="the source's own words">${esc(x.text)}</span>` : `<span class=m title="written from: ${esc(from(x))}">${esc(x.text)}</span>`}${[...new Set(x.refs.map((r) => num(doc.facts[r - 1].src)))].map((k) => `<sup><a href="#r${k}">${k}</a></sup>`).join("")}`;
  const body = doc.sections.map((s) => `<section><h2>${esc(s.h)}</h2>${parasOf(s).map((p) => `<p>${p.map(sentence).join(" ")}</p>`).join("")}</section>`).join("");
  const refs = order.map((si, i) => `<li id="r${i + 1}"><a href="${esc(doc.sources[si].url)}" target="_blank" rel="noopener">${esc(doc.sources[si].title || doc.sources[si].url)}</a></li>`).join("");
  const t = tally(doc);
  return `<!doctype html><meta charset=utf-8><title>${esc(doc.title)}</title><style>body{font:17px/1.7 Georgia,serif;max-width:680px;margin:48px auto;padding:0 24px;color:#1b1b1f}h1{font:700 32px/1.2 system-ui,sans-serif;margin:0 0 6px}h2{font:700 20px system-ui,sans-serif;margin:32px 0 8px}.by{font:13px system-ui;color:#666;margin-bottom:24px}sup a{color:#0d7a70;text-decoration:none;font:600 11px system-ui;padding:0 1px}.q{text-decoration:underline dotted #999;text-underline-offset:4px}.m{cursor:help}.m:hover{background:#eef6f4}ol{font:14px/1.6 system-ui,sans-serif;padding-left:20px}ol a{color:#0d7a70}p{margin:0 0 14px}</style><h1>${esc(doc.title)}</h1><div class=by>${t.words} words · ${order.length} source${order.length === 1 ? "" : "s"} · ${t.quoted} of ${t.all} sentences are the sources' own words (dotted underline). The rest are the model's: hover one to see what it was written from. The check can miss a swap of who did what.</div>${body}<h2>Sources</h2><ol>${refs}</ol>`;
}
const essayMd = (doc) => {
  const { order, num } = numberer(); const t = tally(doc);
  const body = doc.sections.map((s) => `## ${s.h}\n\n${parasOf(s).map((p) => p.map((x) => x.text + " " + [...new Set(x.refs.map((r) => `[${num(doc.facts[r - 1].src)}]`))].join("")).join(" ")).join("\n\n")}`).join("\n\n");
  return `# ${doc.title}\n\n_${t.quoted} of ${t.all} sentences are the sources' own words; the rest are the model's, checked against them._\n\n${body}\n\n## Sources\n\n${order.map((si, i) => `${i + 1}. [${doc.sources[si].title || doc.sources[si].url}](${doc.sources[si].url})`).join("\n")}\n`;
};
const essayOut = (doc) => ({ html: renderEssay(doc), files: [{ name: "essay.md", mime: "text/markdown", text: essayMd(doc) }], doc });

/** Write the chosen sentences under one heading (appending when the essay already has it). Pushes a step. */
async function writeSection(doc, heading, picked, { complete, signal = null, onStep = () => {}, onLive = () => {}, variant = DEFAULT_VARIANT } = {}) {
  onLive(`writing “${heading}”`);
  let sec = doc.sections.find((s) => s.h === heading);
  const fresh = !sec;
  if (fresh) sec = { h: heading, sentences: [] };
  let para = sec.sentences.length ? sec.sentences.at(-1).para + 1 : 0;
  const cut = []; let failed = null, own = 0, quoted = 0;
  for (const idx of groupsOf(picked, variant.group)) {
    if (signal?.aborted) return null;
    let p; try { p = await writeParagraph(idx.map((i) => doc.facts[i].text), { topic: doc.topic, variant, before: sec.sentences.at(-1)?.text ?? "", complete, signal }); }
    catch (e) { if (signal?.aborted) return null; throw e; }
    for (const l of p.lines) { sec.sentences.push({ text: l.text, refs: l.from.map((j) => idx[j] + 1), quoted: l.quoted, para }); l.quoted ? quoted++ : own++; }
    cut.push(...p.cut); failed = p.failed || failed; para++;
  }
  if (!sec.sentences.length) return null;
  if (fresh) doc.sections.push(sec);
  const notes = [`${own} sentence${own === 1 ? "" : "s"} in the model's words, ${quoted} quoted from the sources`];
  if (cut.length) notes.push(`cut ${cut.length}: “${cut[0].text.slice(0, 80)}” — ${cut[0].why}`);
  if (failed) notes.push(`the model failed: ${failed}`);
  onStep({ label: heading, by: own ? "model" : "app", ok: true, text: "", notes, errors: [], artifact: essayOut(doc) });
  return sec;
}

let _memo = null;
const addSource = (doc, url, title) => { let si = doc.sources.findIndex((s) => s.url === url); if (si < 0) { doc.sources.push({ url, title: title || url }); si = doc.sources.length - 1; } return si; };
const addFacts = (doc, paragraphs, src, seen) => { for (const p of paragraphs) for (const text of p.sentences) { const k = text.toLowerCase(); if (seen.has(k)) continue; seen.add(k); doc.facts.push({ text, src, h: p.h, top: p.top ?? p.h }); } };

/** runEssay(ask, { complete, signal, onStep, onLive }) → { ok, html, files, doc, why } */
export async function runEssay(ask, { complete, signal = null, onStep = () => {}, onLive = () => {}, searchWeb = web.searchWeb, findArticles = encyclopedia, read = readArticle, variant = DEFAULT_VARIANT } = {}) {
  const topic = topicOf(ask), wanted = wordsAsked(ask);
  const doc = { title: topic.charAt(0).toUpperCase() + topic.slice(1), topic, sources: [], facts: [], sections: [] };
  const seen = new Set();
  onLive(`reading about “${topic.slice(0, 50)}”`);
  let articles = [], refused = null;
  try { articles = aboutTopic(topic, await findArticles(topic)); } catch (e) { refused = String(e?.message || e); }
  for (const a of articles) {
    if (signal?.aborted) return { ok: false, why: "stopped" };
    if (doc.facts.reduce((n, f) => n + f.text.split(" ").length, 0) >= wanted * 2) break;   // twice what is asked is enough to choose from
    const text = await read(a.url, { signal });
    if (text) addFacts(doc, paragraphsOf(text), addSource(doc, a.url, a.title), seen);
  }
  // No encyclopedia article: the open web, said out loud, keeping only sentences that name the subject (two of its words when it has
  // two). The page reader hands menus over with the article, and nothing here can tell them apart reliably.
  if (!doc.facts.length) {
    onStep({ label: "encyclopedia", by: "app", ok: false, text: "", notes: ["writing from open web pages instead; their text can carry menus and captions"], errors: [{ code: "no article", msg: refused || `no article about “${topic}” could be read`, fix: "" }] });
    _memo = _memo || web.makeMemo();
    const found = await searchWeb(topic, { effort: web.normEffort("deep", "balanced"), memo: _memo, onStep: (s) => { if (s.phase === "reading") onLive(`reading ${s.site || s.url}`); } });
    const t = new Set(contentOf(topic)), need = Math.min(2, t.size);
    const names = (s) => new Set(contentOf(s).filter((x) => t.has(x))).size >= need && !s.includes("&#");
    // the passages the search chose for the query first; whole pages only when it chose none
    for (const pg of (found.passages?.length ? found.passages : found.pages) || []) {
      const title = String(pg.ref || pg.url).split(" — ").pop();
      const sentences = sentencesOf(pg.text).filter(names);
      if (sentences.length) addFacts(doc, [{ h: title.split(" | ")[0], sentences }], addSource(doc, pg.url, title), seen);
    }
  }
  if (signal?.aborted) return { ok: false, why: "stopped" };
  const enough = doc.facts.length >= 4;
  onStep({ label: "sources", by: "app", ok: enough, text: "", notes: [`${doc.facts.length} sentences from ${doc.sources.length} source${doc.sources.length === 1 ? "" : "s"}`], errors: enough ? [] : [{ code: "no sources", msg: doc.facts.length ? "too little was read to write from" : `nothing readable was found about “${topic}”. The model does not write without sources`, fix: "" }] });
  if (!enough) return { ok: false, why: "no sources" };
  // the part the ask points at first; the rest only if that part is too short for the length asked
  const part = partAsked(doc.facts, topic, doc.sources[0]?.title ?? "");
  let picked = choose(doc.facts, wanted, new Set(), part);
  const wordsIn = (list) => list.reduce((n, i) => n + doc.facts[i].text.split(" ").length, 0);
  if (part && wordsIn(picked) < wanted) picked = [...picked, ...choose(doc.facts, wanted - wordsIn(picked), new Set(picked))].sort((a, b) => a - b);
  const heads = [...new Set(picked.map((i) => doc.facts[i].h))];
  onStep({ label: "outline", by: "app", ok: true, text: "", notes: [heads.map((h, i) => `${i + 1}. ${h}`).join("  ·  ")], errors: [] });
  for (const h of heads) {
    if (signal?.aborted) return { ok: false, why: "stopped" };
    await writeSection(doc, h, picked.filter((i) => doc.facts[i].h === h), { complete, signal, onStep, onLive, variant });
  }
  if (!doc.sections.length) return { ok: false, why: "nothing held", ...essayOut(doc) };
  const t = tally(doc);
  if (t.words < wanted * 0.8) onStep({ label: "length", by: "app", ok: false, text: "", notes: [], errors: [{ code: "short", msg: `${t.words} words of the ${wanted} asked: the sources hold no more, and nothing is padded`, fix: "" }] });
  return { ok: true, ...essayOut(doc) };
}

/** One more section on `heading`, from sentences not yet used. */
export async function addSection(doc, heading, opts = {}) {
  const { signal = null, onStep = () => {}, onLive = () => {} } = opts;
  const hw = new Set(contentOf(heading));
  const rank = () => { const used = usedOf(doc); return doc.facts.map((f, i) => ({ i, sc: overlap(contentOf(f.text), hw) + overlap(contentOf(f.h ?? ""), hw) * 3 })).filter((x) => !used.has(x.i) && x.sc > 0).sort((a, b) => b.sc - a.sc).slice(0, RUN * 2).map((x) => x.i).sort((a, b) => a - b); };
  let picked = rank();
  if (picked.length < 2) { await gatherMore(doc, `${doc.topic} ${heading}`, { signal, onLive, searchWeb: opts.searchWeb }); picked = rank(); }
  if (picked.length < 2) { onStep({ label: heading, by: "app", ok: false, text: "", notes: [], errors: [{ code: "no ground", msg: `the sources hold too little for “${heading}”, so the section was left out`, fix: "" }] }); return null; }
  return writeSection(doc, heading, picked, opts);
}

/** Read more of the web for a narrower query and add its checkable sentences to the essay's facts and sources. */
export async function gatherMore(doc, query, { signal = null, onLive = () => {}, searchWeb = web.searchWeb } = {}) {
  onLive(`reading more on “${query.slice(0, 50)}”`);
  _memo = _memo || web.makeMemo(); const before = doc.facts.length; const seen = new Set(doc.facts.map((f) => f.text.toLowerCase())); const qset = new Set(contentOf(query));
  let found; try { found = await searchWeb(query, { effort: "deep", memo: _memo, onStep: (s) => { if (s.phase === "reading") onLive(`reading ${s.site || s.url}`); } }); } catch (e) { return 0; }
  if (signal?.aborted) return 0;
  for (const p of [...(found.pages || []), ...(found.passages || [])]) {
    const best = sentencesOf(p.text).map((s, i) => ({ s, i, sc: overlap(contentOf(s), qset) })).filter((x) => x.sc > 0).sort((a, b) => b.sc - a.sc).slice(0, 14).sort((a, b) => a.i - b.i).map((x) => x.s);
    if (best.length) addFacts(doc, [{ h: String(p.ref || "").split(" — ").pop() || "More", sentences: best }], addSource(doc, p.url, String(p.ref || p.url).split(" — ").pop()), seen);
  }
  return doc.facts.length - before;
}

/** "make it longer" / "1500 words" / "add 4 more sections": more of what the sources hold and the essay has not used. */
export async function extendEssay(doc, ask, opts = {}) {
  const { signal = null, onStep = () => {}, onLive = () => {} } = opts;
  const have = tally(doc).words; const m = /add\s+(\d{1,2})\s+more/i.exec(ask);
  const wanted = m ? +m[1] * LENGTH.section : /(?:words?|sections|parts)/i.test(ask) ? wordsAsked(ask) - have : LENGTH.section * 3;
  if (wanted <= 0) { onStep({ label: "length", by: "app", ok: true, text: "", notes: [`already ${have} words; ask for a larger number, or “make it longer”`], errors: [] }); return 0; }
  let picked = choose(doc.facts, wanted, usedOf(doc));
  if (!picked.length) { await gatherMore(doc, doc.topic, { signal, onLive, searchWeb: opts.searchWeb }); picked = choose(doc.facts, wanted, usedOf(doc)); }
  if (!picked.length) { onStep({ label: "length", by: "app", ok: false, text: "", notes: [], errors: [{ code: "no ground", msg: "the sources hold nothing more to add", fix: "" }] }); return 0; }
  let added = 0;
  for (const h of [...new Set(picked.map((i) => doc.facts[i].h ?? "More"))]) {
    if (signal?.aborted) break;
    if (await writeSection(doc, h, picked.filter((i) => (doc.facts[i].h ?? "More") === h), opts)) added++;
  }
  return added;
}

/* ============================ EXTRACT ============================ */
async function fetchRaw(url, signal, bridge) {
  const wk = /^https?:\/\/([a-z-]+)\.wikipedia\.org\/wiki\/([^?#]+)/i.exec(url);
  if (wk) { try { const r = await fetch(`https://${wk[1]}.wikipedia.org/w/api.php?action=parse&format=json&origin=*&prop=text|displaytitle&redirects=1&page=${encodeURIComponent(decodeURIComponent(wk[2]))}`, { signal, credentials: "omit" }); const j = await r.json(); const h = j?.parse?.text?.["*"]; if (h) return { raw: `<title>${j.parse.title} - Wikipedia</title>` + h, via: "Wikipedia's own API" }; } catch (e) { if (signal?.aborted) throw e; } }
  const tries = [["this machine", url]]; if (bridge) tries.push(["the bridge", `${bridge}/api/page?url=${encodeURIComponent(url)}`]);
  for (const [via, target] of tries) {
    try { const r = await fetch(target, { signal, credentials: "omit" }); if (!r.ok) continue; const t = (await r.text()).slice(0, 1500000); if (t.length > 200 && /<(html|body|table|ul|div|p)\b/i.test(t)) return { raw: t, via }; } catch (e) { if (signal?.aborted) throw e; }
  }
  return null;
}
const cell = (el) => one(el.textContent.replace(/\[(?:[a-z]|\d{1,3}|citation needed|note \d+)\]/gi, ""));
const csvCell = (v) => { const s = String(v ?? ""); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
export const toCsv = (headers, rows) => [headers, ...rows].filter((r) => r && r.length).map((r) => r.map(csvCell).join(",")).join("\n");

export function parseHtml(raw, url) {
  const doc = new DOMParser().parseFromString(raw, "text/html");
  doc.querySelectorAll("script:not([type='application/ld+json']),style,noscript,svg,iframe").forEach((n) => n.remove());
  const abs = (h) => { try { return new URL(h, url).href; } catch { return null; } };
  const out = { title: one(doc.title) || url, url, meta: {}, tables: [], lists: [], links: [], jsonld: [] };
  for (const m of doc.querySelectorAll("meta[name=description],meta[property='og:description'],meta[property='og:title'],meta[property='og:site_name']")) out.meta[m.getAttribute("name") || m.getAttribute("property")] = one(m.getAttribute("content"));
  for (const s of doc.querySelectorAll("script[type='application/ld+json']")) { try { const j = JSON.parse(s.textContent); out.jsonld.push(...(Array.isArray(j) ? j : j["@graph"] || [j])); } catch {} }
  let heading = "";
  for (const el of doc.querySelectorAll("h1,h2,h3,h4,table,ul,ol")) {
    const tag = el.tagName.toLowerCase();
    if (/^h\d$/.test(tag)) { heading = cell(el).slice(0, 100); continue; }
    if (el.closest("nav,header,footer,aside,[role=navigation]") || (tag !== "table" && el.parentElement?.closest("li,table"))) continue;
    if (tag === "table") {
      const trs = [...el.querySelectorAll("tr")].filter((tr) => !tr.closest("table") || tr.closest("table") === el);
      const rows = trs.map((tr) => [...tr.children].filter((c) => /^t[dh]$/i.test(c.tagName)).map(cell)); if (rows.length < 2) continue;
      const hdrRow = trs[0] && [...trs[0].children].every((c) => c.tagName === "TH") ? 0 : -1;
      const w = Math.max(...rows.map((r) => r.length)); const headers = hdrRow === 0 ? rows[0] : Array.from({ length: w }, (_, i) => `column ${i + 1}`);
      out.tables.push({ heading: one(el.querySelector("caption")?.textContent) || heading, headers, rows: rows.slice(hdrRow === 0 ? 1 : 0).filter((r) => r.some(Boolean)).slice(0, 500) });
    } else {
      const items = [...el.children].filter((c) => c.tagName === "LI").map(cell).filter(Boolean); if (items.length < 3) continue;
      out.lists.push({ heading, ordered: tag === "ol", items: items.slice(0, 300) });
    }
  }
  const seen = new Set();
  for (const a of doc.querySelectorAll("a[href]")) { const text = cell(a), href = abs(a.getAttribute("href")); if (!href || !/^https?:/.test(href) || text.length < 3 || text.length > 120 || seen.has(href)) continue; seen.add(href); out.links.push({ text, href }); if (out.links.length >= 300) break; }
  return out;
}
/** What is left when only the page's TEXT could be read (no markup): bullet / numbered lines and "key: value" lines. */
export function parseText(text, url, title) {
  const lines = String(text).split("\n").map(one).filter(Boolean);
  const items = lines.filter((l) => /^([-*\u2022]|\d+[.)])\s+\S/.test(l)).map((l) => l.replace(/^([-*\u2022]|\d+[.)])\s+/, ""));
  const kv = lines.map((l) => /^([A-Z][\w &/-]{1,30}):\s+(.{1,200})$/.exec(l)).filter(Boolean).map((m) => [m[1], m[2]]);
  return { title: title || url, url, meta: {}, tables: kv.length >= 3 ? [{ heading: "Key: value lines", headers: ["key", "value"], rows: kv.slice(0, 300) }] : [], lists: items.length >= 3 ? [{ heading: "Listed lines", ordered: false, items: items.slice(0, 300) }] : [], links: [], jsonld: [], textOnly: true, paragraphs: lines.filter((l) => l.length > 80).slice(0, 40) };
}

function primaryOf(d, ask) {
  const q = new Set(words(String(ask).replace(URL_RE, " "))); const cands = []; const wantT = /\btables?\b/i.test(ask), wantL = /\blists?\b/i.test(ask);
  d.tables.forEach((t, i) => cands.push({ kind: "table", i, sc: overlap(words([t.heading, ...t.headers].join(" ")), q) * 20 + Math.min(40, t.rows.length * t.headers.length / 4) + (wantT ? 30 : 0) }));
  d.lists.forEach((l, i) => cands.push({ kind: "list", i, sc: overlap(words(l.heading + " " + l.items.slice(0, 5).join(" ")), q) * 20 + Math.min(25, l.items.length / 2) + (wantL ? 30 : 0) }));
  if (d.links.length >= 5) cands.push({ kind: "links", i: 0, sc: (/\blinks?|urls?|headlines?\b/i.test(ask) ? 30 : 0) + 3 });
  return cands.sort((a, b) => b.sc - a.sc)[0] || null;
}
function tableHtml(headers, rows, cap = 60) {
  return `<div class=tw><table><thead><tr>${headers.map((h) => `<th>${esc(h)}</th>`).join("")}</tr></thead><tbody>${rows.slice(0, cap).map((r) => `<tr>${headers.map((_, i) => `<td>${esc(r[i] ?? "")}</td>`).join("")}</tr>`).join("")}</tbody></table></div>${rows.length > cap ? `<div class=more>${rows.length - cap} more rows in the download</div>` : ""}`;
}
function renderExtract(d, prim, via) {
  const blocks = [];
  d.tables.forEach((t, i) => blocks.push({ main: prim?.kind === "table" && prim.i === i, h: `${t.heading || "Table " + (i + 1)} <small>${t.rows.length} rows × ${t.headers.length}</small>`, b: tableHtml(t.headers, t.rows) }));
  d.lists.forEach((l, i) => blocks.push({ main: prim?.kind === "list" && prim.i === i, h: `${l.heading || "List " + (i + 1)} <small>${l.items.length} items</small>`, b: `<ul>${l.items.slice(0, 60).map((x) => `<li>${esc(x)}</li>`).join("")}</ul>` }));
  if (d.links.length) blocks.push({ main: prim?.kind === "links", h: `Links <small>${d.links.length}</small>`, b: tableHtml(["text", "href"], d.links.map((l) => [l.text, l.href]), 40) });
  if (d.jsonld.length) blocks.push({ main: false, h: `Structured data the page declares <small>${d.jsonld.length}</small>`, b: `<pre>${esc(JSON.stringify(d.jsonld, null, 2).slice(0, 4000))}</pre>` });
  if (d.paragraphs?.length && !blocks.length) blocks.push({ main: false, h: "Text", b: d.paragraphs.slice(0, 10).map((p) => `<p>${esc(p)}</p>`).join("") });
  blocks.sort((a, b) => b.main - a.main);
  return `<!doctype html><meta charset=utf-8><title>${esc(d.title)}</title><style>body{font:14px/1.5 system-ui,sans-serif;margin:0;padding:24px;color:#1b1b1f}h1{font-size:20px;margin:0 0 4px}.s{color:#666;font-size:13px;margin-bottom:18px;overflow-wrap:anywhere}h2{font-size:15px;margin:22px 0 8px}h2 small{font-weight:400;color:#666;margin-left:6px}.main h2:before{content:"extracted \u2192 ";color:#0d7a70;font-weight:700}.tw{overflow:auto;border:1px solid #ddd;border-radius:8px;max-height:420px}table{border-collapse:collapse;width:100%}th,td{padding:6px 10px;text-align:left;border-bottom:1px solid #eee;vertical-align:top}th{background:#f4f4f6;position:sticky;top:0}ul{margin:0;padding-left:20px}pre{background:#f4f4f6;padding:12px;border-radius:8px;overflow:auto;font-size:12px}.more{font-size:12px;color:#666;margin-top:4px}</style><h1>${esc(d.title)}</h1><div class=s>${esc(d.url)} · read by ${esc(via)}${d.textOnly ? " · page text only (no markup reachable), so only listed and key: value lines could be found" : ""}</div>${blocks.map((x) => `<div class="${x.main ? "main" : ""}"><h2>${x.h}</h2>${x.b}</div>`).join("") || "<p>Nothing structured was found on this page.</p>"}`;
}

/** runExtract(ask, { signal, onStep, onLive, bridge }) → { ok, html, files, why } */
export async function runExtract(ask, { signal = null, onStep = () => {}, onLive = () => {}, bridge = null } = {}) {
  const url = urlOf(ask); if (!url) return { ok: false, why: "no URL in the ask" };
  onLive(`reading ${new URL(url).hostname}`);
  let d = null, via = "";
  const got = await fetchRaw(url, signal, bridge || web.getBridge?.());
  if (got) { d = parseHtml(got.raw, url); via = got.via; }
  else {
    const rd = await web.readText(url, { direct: false });
    if (!rd.ok) { onStep({ label: "read the page", by: "app", ok: false, text: "", notes: [], errors: [{ code: "unreachable", msg: `${url} could not be read (${rd.error || "refused"}). Sites that block other pages need the extension or the bridge`, fix: "" }] }); return { ok: false, why: "unreachable" }; }
    d = parseText(rd.text, url, rd.title); via = rd.via || "a text reader";
  }
  const prim = primaryOf(d, ask);
  onStep({ label: "read the page", by: "app", ok: true, text: "", notes: [`${d.title} · read by ${via}`, `found ${d.tables.length} table${d.tables.length === 1 ? "" : "s"}, ${d.lists.length} list${d.lists.length === 1 ? "" : "s"}, ${d.links.length} links, ${d.jsonld.length} structured-data block${d.jsonld.length === 1 ? "" : "s"}`], errors: [] });
  if (!prim && !d.jsonld.length && !d.paragraphs?.length) { onStep({ label: "parse", by: "app", ok: false, text: "", notes: [], errors: [{ code: "nothing structured", msg: "no table, list or links of useful size on this page", fix: "" }] }); return { ok: false, why: "nothing structured" }; }
  const files = []; let what = "";
  if (prim?.kind === "table") { const t = d.tables[prim.i]; files.push({ name: "extracted.csv", mime: "text/csv", text: toCsv(t.headers, t.rows) }); what = `table “${t.heading || prim.i + 1}” (${t.rows.length} rows)`; }
  else if (prim?.kind === "list") { const l = d.lists[prim.i]; files.push({ name: "extracted.csv", mime: "text/csv", text: toCsv(["item"], l.items.map((x) => [x])) }); what = `list “${l.heading || prim.i + 1}” (${l.items.length} items)`; }
  else if (prim?.kind === "links") { files.push({ name: "extracted.csv", mime: "text/csv", text: toCsv(["text", "href"], d.links.map((l) => [l.text, l.href])) }); what = `the page's links (${d.links.length})`; }
  files.push({ name: "page.json", mime: "application/json", text: JSON.stringify(d, null, 2) });
  const html = renderExtract(d, prim, via);
  onStep({ label: "parse", by: "app", ok: true, text: "", notes: [prim ? `main result: ${what}, chosen by how well it matches your words and its size` : "only structured data was found", "parsed by the app; no model was used, so nothing was invented"], errors: [], artifact: { html, files } });
  return { ok: true, html, files };
}

/** A literal replace over an artifact's text (not its tags), for follow-ups like change “a” to “b”. */
export function replaceInArtifact(art, from, to) {
  const rx = new RegExp(from.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "gi"); let n = 0;
  const html = String(art.html).split(/(<[^>]+>|<style[\s\S]*?<\/style>)/i).map((p, i) => (i % 2 ? p : p.replace(rx, () => (n++, to)))).join("");
  const files = (art.files || []).map((f) => ({ ...f, text: f.text.replace(rx, () => (n++, to)) }));
  return n ? { ...art, html, files, doc: art.doc ? JSON.parse(JSON.stringify(art.doc).replace(rx, to.replace(/"/g, '\\"'))) : art.doc } : null;
}
export { renderEssay, essayOut };
