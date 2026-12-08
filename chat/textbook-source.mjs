/** OPEN TEXTBOOKS from the eCampusOntario Open Library catalogue. Metadata only (title, authors, licence, a link): no book text is fetched here.
 *  The catalogue's own web page asks this public search service with no sign-in (platform.ecampusontario.ca/search-service/ItemSearch/Search, keyword `k`);
 *  it is not documented for outside use, so a changed reply simply yields nothing, requests are single and light, and only the topic words are sent.
 *  DECLARED, typed in, English: the words that name the thing asked for rather than the topic, how many books are shown, how long to wait. */
export const DIALS = Object.freeze({ keep: 4, ms: 15000, about: 160 });
const API = "https://platform.ecampusontario.ca/search-service/ItemSearch/Search", PAGE = "https://openlibrary.ecampusontario.ca/item-details/";
const withdrawn = (t) => /^withdrawn\b/i.test(String(t));   // regex-ok: the catalogue's own fixed marker for a retracted record, a field value and not language
const NAMES_THE_THING = new Set(["textbook", "book", "open", "free", "oer", "resource", "text", "library"]);
const low = (r) => String(r?.lemma ?? r?.form ?? "").toLowerCase();

const get = async (url, ms) => { const r = await fetch(url, { headers: { "user-agent": "khora-chat", accept: "application/json" }, signal: AbortSignal.timeout(ms) }); if (!r.ok) throw new Error(`HTTP ${r.status}`); return r.json(); };

/** textbookAsk(rows) -> the topic words of "is there an open textbook on grammar?", or null where no textbook is asked for or no topic is named */
export function textbookAsk(rows) {
  if (!rows.some((r) => r.upos === "NOUN" && ["textbook", "textbooks"].includes(String(r.form).toLowerCase()))) return null;
  const topic = rows.filter((r) => ["NOUN", "PROPN", "ADJ"].includes(r.upos) && !NAMES_THE_THING.has(low(r))).map((r) => r.form);
  return topic.length ? topic.join(" ") : null;
}

const firstSentence = (s) => { const t = String(s ?? "").split(/\s+/).filter(Boolean).join(" "); return t.length > DIALS.about ? `${t.slice(0, DIALS.about - 1).trim()}…` : t; };   // regex-ok: white space only; cut by length, not by reading a sentence

/** textbooksFor(topic) -> { total, books: [{ title, authors, licence, licenceUrl, noncommercial, link, about }] }; the setting in force decides whether the request is sent */
export async function textbooksFor(topic, { getJson = get } = {}) {
  const d = await getJson(`${API}?${new URLSearchParams({ k: topic })}`, DIALS.ms);
  const items = (d?.indexItems ?? []).filter((x) => x.itemIdentifier && x.title_EN && !withdrawn(x.title_EN) && (x.authorNames ?? []).every((a) => !withdrawn(a)));
  const books = items.filter((x) => (x.itemTypes ?? []).includes("Textbook")).slice(0, DIALS.keep).map((x) => {
    const [name, url] = String(x.licence ?? "").split("|").map((s) => s.trim());
    return { title: x.title_EN, authors: (x.authorNames ?? []).slice(0, 3), licence: name || null, licenceUrl: url || null, noncommercial: /\bNC\b/.test(name ?? ""), link: `${PAGE}?id=${x.itemIdentifier}`, about: firstSentence(x.abstract_EN) };
  });
  return { total: Number(d?.totalCount ?? items.length), books };
}

/** textbookReply(message, { rowsOf, getJson }) -> a reply, or null where the message does not ask for a textbook */
export async function textbookReply(message, { rowsOf, getJson } = {}) {
  const topic = textbookAsk(rowsOf(String(message).trim()) ?? []); if (!topic) return null;
  let r; try { r = await textbooksFor(topic, { getJson }); } catch (e) { const why = String(e?.message ?? e); return { type: "reference", handled: false, gap: "giver_unreachable", text: /local only/.test(why) ? "I didn't look in the open textbook catalogue: local-only mode is on, so nothing leaves this computer." : /switched off/.test(why) ? "I didn't look in the open textbook catalogue: eCampusOntario is switched off in privacy settings." : `I couldn't reach the open textbook catalogue just now (${why.slice(0, 80)}).`, cites: [], trace: [{ step: "textbooks", topic, gap: why.slice(0, 120) }] }; }
  if (!r.books.length) return { type: "reference", handled: false, gap: "nothing_fills_the_void", text: `The open textbook catalogue has no textbook that matches “${topic}”.`, cites: [{ label: "eCampusOntario Open Library" }], trace: [{ step: "textbooks", topic, matches: r.total }] };
  const lines = r.books.map((b) => `${b.title}${b.authors.length ? `, by ${b.authors.join(", ")}` : ""} (${b.licence ?? "licence not given"}${b.noncommercial ? ", non-commercial" : ""}). ${b.about}`.trim());
  return { type: "reference", handled: true, text: `The eCampusOntario Open Library lists ${r.total} ${r.total === 1 ? "match" : "matches"} for “${topic}”. Textbooks among them:\n\n${lines.map((l, i) => `${i + 1}. ${l}`).join("\n")}`, evidence: r.books.map((b) => ({ order: null, text: `${b.title} (${b.licence ?? "licence not given"})`, given: "eCampusOntario Open Library" })), cites: r.books.map((b) => ({ label: "eCampusOntario Open Library", id: b.title, url: b.link })), trace: [{ step: "textbooks", topic, matches: r.total, shown: r.books.length }] };
}
