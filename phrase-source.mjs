// native/chat/phrase-source.mjs — REAL USES OF A PHRASE, from the Library of Congress newspaper pages (loc.gov, Chronicling America). Its phrase search is loose
// (measured 2026-12-04: 2 of 25 pages held the words asked), so a page counts only if its own text holds the phrase exactly. Only the phrase is sent.
// DECLARED, typed in: pages looked at, examples kept, characters of context, the pause between pages, the time allowed.
export const DIALS = Object.freeze({ pages: 25, keep: 5, context: 140, pauseMs: 1000, searchMs: 90000, pageMs: 20000, totalMs: 150000, archiveKeep: 3, archiveMs: 20000 });
const SEARCH = "https://www.loc.gov/collections/chronicling-america/", TEXT = "https://tile.loc.gov/text-services/word-coordinates-service";
const get = async (url, ms) => { const r = await fetch(url, { headers: { "user-agent": "khora-chat", accept: "application/json" }, signal: AbortSignal.timeout(ms) }); if (!r.ok) throw new Error(`HTTP ${r.status}`); return r.json(); };
const isLetter = (c) => !!c && c.toLowerCase() !== c.toUpperCase();
/** the text as compared: lower case, one kind of apostrophe, single spaces */
export const flat = (s) => String(s ?? "").replaceAll("’", "'").replaceAll("‘", "'").split(/\s+/).filter(Boolean).join(" "); // regex-ok: white space only
export function exactAt(text, phrase) {
  const t = flat(text), low = t.toLowerCase(), want = flat(phrase).toLowerCase(); if (!want) return null;
  for (let i = low.indexOf(want); i >= 0; i = low.indexOf(want, i + 1)) if (!isLetter(low[i - 1]) && !isLetter(low[i + want.length])) return { before: t.slice(Math.max(0, i - DIALS.context), i), hit: t.slice(i, i + want.length), after: t.slice(i + want.length, i + want.length + DIALS.context) };
  return null;
}
// THE INTERNET ARCHIVE's full-text search: fast, and not a documented service, so a changed reply simply yields nothing. A hit counts only if its own shown
// text holds the phrase exactly. These are uses somebody printed or uploaded, shown with their title: evidence that the words are used so, nothing more.
const ARCHIVE = "https://be-api.us.archive.org/ia-pub-fts-api";
/** archiveExamples(phrase) -> [{ title, year, url, quote }], one per title, at most DIALS.archiveKeep */
export async function archiveExamples(phrase, { getJson = get } = {}) {
  const found = await getJson(`${ARCHIVE}?${new URLSearchParams({ q: `!L "${flat(phrase)}"`, size: String(DIALS.pages) })}`, DIALS.archiveMs);
  const out = [], seen = new Set();
  for (const h of found?.hits?.hits ?? []) {
    if (out.length >= DIALS.archiveKeep) break;
    const f = h.fields ?? {}, id = [f.identifier].flat()[0], title = [f.meta_title].flat()[0] ?? id; if (!id || seen.has(String(title).toLowerCase())) continue;
    const at = (h.highlight?.text ?? []).map((t) => exactAt(String(t).replaceAll("{{{", "").replaceAll("}}}", ""), phrase)).find(Boolean); if (!at) continue;
    seen.add(String(title).toLowerCase());
    out.push({ title: String(title), year: [f.meta_year].flat()[0] ?? null, url: `https://archive.org/details/${encodeURIComponent(id)}`, quote: `${at.before}${at.hit}${at.after}`.trim() });
  }
  return out;
}

/** phraseExamples(phrase) -> { phrase, reported, looked, examples: [{ date, url, quote }] } */
export async function phraseExamples(phrase, { getJson = get, pause = (ms) => new Promise((r) => setTimeout(r, ms)), now = Date.now } = {}) {
  const t0 = now(), found = await getJson(`${SEARCH}?${new URLSearchParams({ qs: flat(phrase), ops: "PHRASE", searchType: "advanced", dl: "page", c: String(DIALS.pages), fo: "json" })}`, DIALS.searchMs);
  const out = { phrase: flat(phrase), reported: found?.pagination?.of ?? null, looked: 0, examples: [] };
  for (const r of found?.results ?? []) {
    if (out.examples.length >= DIALS.keep || now() - t0 > DIALS.totalMs) break;
    let segment = null; try { segment = new URL(r.word_coordinates_url).searchParams.get("segment"); } catch { /* no text for this page */ }
    if (!segment) continue;
    let page = null; try { page = await getJson(`${TEXT}?${new URLSearchParams({ segment, format: "alto_xml", full_text: "1" })}`, DIALS.pageMs); } catch (e) { if (e?.code === "FOLD_PRIVACY") throw e; continue; }
    out.looked++;
    const at = exactAt(Object.values(page ?? {}).map((v) => v?.full_text ?? "").join(" "), phrase);
    if (at) out.examples.push({ date: r.date ?? null, url: r.id ?? r.url ?? null, quote: `${at.before}${at.hit}${at.after}`.trim() });
    await pause(DIALS.pauseMs);
  }
  return out;
}
