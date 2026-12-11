// native/chat/givens.mjs — A GIVEN IS NEVER ANONYMOUS, AND A FACT IS ASKED OF THE GIVER THAT HOLDS IT.
//
// Two things. (1) The record of a given: which source, which entry, where to see it, when it was read, under what licence, and the words it said. "The dictionary" is not a given;
// "English Wiktionary, dog (noun), read 2026-11-30, CC BY-SA 4.0, ‘…’" is. (2) The questions a structured giver answers better than a page search can: a QUESTION is read off the reader's
// rows into (which relation, of which thing), the relation is a DECLARED Wikidata property, and the answer is the values the entry holds, with the entry named. Ages and orders are
// computed from the dates the entries hold. No model; a question this table does not cover is not guessed at: the caller goes on.
//
// What would prove it wrong: an answer naming an entry that does not hold the stated value; a value said without its entry; a question about something the user told the chat answered from
// outside; an entry picked that lacks the property.

export const LICENSES = Object.freeze({ Wikidata: "CC0 1.0", Wikipedia: "CC BY-SA 4.0", "English Wiktionary": "CC BY-SA 4.0" });
const API = "https://www.wikidata.org/w/api.php", PAGE = "https://www.wikidata.org/wiki/";
const q = (o) => new URLSearchParams(o).toString();
const low = (r) => String(r.lemma ?? r.form ?? "").toLowerCase();

/** a cite with everything a reader needs to check it */
export const given = (label, { id = null, url = null, quote = null, retrieved = new Date().toISOString() } = {}) => ({ label, ...(id ? { id } : {}), ...(url ? { url } : {}), ...(quote ? { quote } : {}), retrieved, ...(LICENSES[label] ? { license: LICENSES[label] } : {}) });

// THE DECLARED RELATIONS: the English reader's verb or noun -> the Wikidata properties that hold it, and how the answer is said (S = the thing asked about, V = what the entry holds).
export const BY_VERB = Object.freeze({
  discover: { props: ["P61"], say: (S, V) => `${V} is credited with discovering ${S}.` }, invent: { props: ["P61"], say: (S, V) => `${V} is credited with inventing ${S}.` },
  paint: { props: ["P170"], named: true, say: (S, V) => `${S} was painted by ${V}.` }, write: { props: ["P50"], named: true, say: (S, V) => `${S} was written by ${V}.` },
  compose: { props: ["P86"], named: true, say: (S, V) => `${S} was composed by ${V}.` }, direct: { props: ["P57"], named: true, say: (S, V) => `${S} was directed by ${V}.` },
  found: { props: ["P112"], named: true, say: (S, V) => `${S} was founded by ${V}.` },
});
export const BY_NOUN = Object.freeze({
  capital: { props: ["P36"], say: (S, V) => `The capital of ${S} is ${V}.` }, population: { props: ["P1082"], say: (S, V, when) => `${S} has a population of ${V}${when ? ` (as of ${when})` : ""}.` },
  currency: { props: ["P38"], say: (S, V) => `${S} uses ${V}.` }, author: { props: ["P50"], say: (S, V) => `The author of ${S} is ${V}.` },
  director: { props: ["P57"], say: (S, V) => `The director of ${S} is ${V}.` }, founder: { props: ["P112"], say: (S, V) => `${S} was founded by ${V}.` },
  inventor: { props: ["P61"], say: (S, V) => `${V} is credited with inventing ${S}.` }, area: { props: ["P2046"], say: (S, V) => `The area of ${S} is ${V}.` },
});
const BY_MEASURE = Object.freeze({
  tall: [{ prop: "P2048", say: (S, V) => `${S} is ${V} tall.` }, { prop: "P2044", say: (S, V) => `${S} stands ${V} above sea level.` }],
  high: [{ prop: "P2044", say: (S, V) => `${S} stands ${V} above sea level.` }, { prop: "P2048", say: (S, V) => `${S} is ${V} high.` }],
});

const under = (rows, id) => { const sub = new Set([id]); for (let grew = true; grew;) { grew = false; for (const r of rows) if (sub.has(r.head) && !sub.has(r.id)) { sub.add(r.id); grew = true; } } return rows.filter((r) => sub.has(r.id)).sort((a, b) => a.id - b.id); };
const phrase = (rows) => rows.filter((r, i) => r.upos !== "PUNCT" && !(i === 0 && ["DET", "ADP"].includes(r.upos)) && !(i === 1 && r.upos === "DET")).map((r) => r.form).join(" ");
/** runs of proper nouns, in order: the names a sentence holds ("Tolstoy", "Mount Everest") */
const nameRuns = (rows) => { const runs = []; let prev = -9; for (const r of rows) if (r.upos === "PROPN") { if (r.id === prev + 1) runs.at(-1).push(r.form); else runs.push([r.form]); prev = r.id; } return runs.map((x) => x.join(" ")); };

/** factQuestion(rows) -> { kind, … , words } or null. `words` are the content words of the thing asked about (the caller checks the thread does not hold them). */
export function factQuestion(rows) {
  const content = rows.filter((r) => r.upos !== "PUNCT"); if (!content.length) return null;
  const has = (...ws) => content.some((r) => ws.includes(low(r)) || ws.includes(String(r.form).toLowerCase()));
  const wh = content.find((r) => ["who", "whom", "what", "how", "when"].includes(low(r)));
  const names = nameRuns(content);
  const of = (kind, more) => ({ kind, words: [...(more.names ?? []), more.subject ?? ""].join(" ").toLowerCase().split(" ").filter(Boolean), ...more });
  // how old / who was older / born before
  if (wh && low(wh) === "how" && has("old") && names.length) return of("age", { subject: names[0] });
  if (names.length >= 2 && has("older", "younger", "old")) { const w = has("younger") ? "younger" : "older"; if (wh && ["who", "whom"].includes(low(wh))) return of("compare", { names: names.slice(0, 2), want: w }); }
  if (!wh && has("born", "bear") && has("before", "after")) { const ns = content.filter((r) => r.upos === "PROPN" || (r.deprel === "advcl" && r.form[0] !== r.form[0].toLowerCase())).map((r) => r.form); if (ns.length >= 2) return of("order", { names: [ns[0], ns.at(-1)], before: has("before") }); }
  if (!wh) return null;
  // how tall / how high is X
  const measure = content.find((r) => BY_MEASURE[String(r.form).toLowerCase()]);
  if (low(wh) === "how" && measure && names.length) return of("measure", { subject: names.join(" "), tries: BY_MEASURE[String(measure.form).toLowerCase()] });
  // "who discovered X", "who wrote X"
  const verb = content.find((r) => r.upos === "VERB" && BY_VERB[low(r)]);
  if (verb && ["who", "whom"].includes(low(wh)) && wh.head === verb.id) {
    const obj = rows.find((r) => r.head === verb.id && r.deprel === "obj" && r.id !== wh.id); if (!obj) return null;
    const subject = phrase(under(rows, obj.id)), rel = BY_VERB[low(verb)];
    if (!subject || (rel.named && !under(rows, obj.id).some((r) => r.upos === "PROPN"))) return null;
    return of("property", { subject, rel });
  }
  // "what is the capital of X", "who is the author of X"
  const noun = content.find((r) => r.upos === "NOUN" && BY_NOUN[low(r)]);
  if (noun) {
    const comp = rows.find((r) => r.head === noun.id && r.deprel === "nmod" && under(rows, r.id).some((x) => x.deprel === "case"));
    if (comp) return of("property", { subject: phrase(under(rows, comp.id)), rel: BY_NOUN[low(noun)] });
    if (wh.deprel === "det" && wh.head === noun.id && names.length) return of("property", { subject: names[0], rel: BY_NOUN[low(noun)] });   // "what currency does Japan use"
  }
  return null;
}

// A DATE IS SAID IN THE CALENDAR WE USE: an entry may hold the same day twice, Julian ("Old Style") and Gregorian, with the Julian one preferred (Tolstoy died on 20 November 1910, written 7 November
// in the calendar of his own country). The Gregorian statement is read where there is one; a date held only in the Julian calendar is said as such.
const GREGORIAN = "Q1985727";
const isGregorian = (c) => String(c.mainsnak?.datavalue?.value?.calendarmodel ?? GREGORIAN).endsWith(GREGORIAN);
export const kept = (claims, p) => { let all = (claims?.[p] ?? []).filter((c) => c.rank !== "deprecated" && c.mainsnak?.datavalue); if (all.some((c) => c.mainsnak.datavalue.type === "time" && isGregorian(c))) all = all.filter(isGregorian); const pref = all.filter((c) => c.rank === "preferred"); return pref.length ? pref : all; };
/** the languages a Wikidata name is read in, in order: English, then `mul` (the label an item carries when its name is the same in every language). ONE declaration: the reader below, the relation door and the
 *  office-holder door's query service all read it (found 2026-12-09: that door asked for "en" alone, so an item named only in `mul` came back as its own id: "President of India is Q131302672"). */
export const NAME_LANGUAGES = Object.freeze(["en", "mul"]);
/** the name an entity carries, or null: an id is not a name, and a caller that has none says so rather than say the id */
export const labelOf = (e) => { for (const l of NAME_LANGUAGES) { const v = e?.labels?.[l]?.value; if (v) return v; } return null; };
const timeParts = (v) => { const t = String(v?.time ?? ""), [y, m, d] = t.slice(1, t.indexOf("T")).split("-").map(Number); return { y: t.startsWith("-") ? -y : y, m, d, precision: v?.precision ?? 11, julian: !!v?.calendarmodel && !String(v.calendarmodel).endsWith(GREGORIAN) && y > 1582 }; };
export const sayDate = ({ y, m, d, precision, julian }) => { const year = y < 0 ? `${-y} BCE` : `${y}`; const month = m ? new Date(Date.UTC(2000, m - 1, 1)).toLocaleDateString("en-GB", { month: "long", timeZone: "UTC" }) : ""; return `${precision >= 11 ? `${d} ${month} ${year}` : precision === 10 ? `${month} ${year}` : year}${julian ? " (Julian calendar)" : ""}`; };
const yearsBetween = (a, b) => b.y - a.y - (a.precision >= 10 && b.precision >= 10 && (b.m < a.m || (b.m === a.m && a.precision >= 11 && b.precision >= 11 && b.d < a.d)) ? 1 : 0);

/** the entry for a name that HOLDS one of the properties: the giver's search order, first that has it */
async function entryWith(getJson, name, props) {
  const found = (await getJson(`${API}?${q({ action: "wbsearchentities", search: name, language: "en", uselang: "en", type: "item", limit: "7", format: "json", origin: "*" })}`)).search ?? [];
  if (!found.length) return null;
  const ents = (await getJson(`${API}?${q({ action: "wbgetentities", ids: found.map((x) => x.id).join("|"), props: "claims|labels|descriptions", languages: "en|mul", format: "json", origin: "*" })}`)).entities ?? {};
  for (const hit of found) { const e = ents[hit.id], prop = props.find((p) => kept(e?.claims, p).length); if (prop) return { id: hit.id, prop, claims: e.claims, label: labelOf(e) ?? hit.label ?? name, description: e.descriptions?.en?.value ?? hit.description ?? null }; }
  return null;
}
const labels = async (getJson, ids) => { if (!ids.length) return []; const ents = (await getJson(`${API}?${q({ action: "wbgetentities", ids: ids.join("|"), props: "labels", languages: "en|mul", format: "json", origin: "*" })}`)).entities ?? {}; return ids.map((id) => labelOf(ents[id])).filter(Boolean); };
const listed = (xs) => (xs.length < 2 ? xs[0] ?? "" : `${xs.slice(0, -1).join(", ")} and ${xs.at(-1)}`);
const entryGiven = (e, prop, quote) => given("Wikidata", { id: `${e.id} ${prop}`, url: `${PAGE}${e.id}#${prop}`, quote: `${e.label}${e.description ? ` (${e.description})` : ""}: ${quote}` });

/** answerFact(question, { getJson, now }) -> { ok, text, cites, working: [..], names: [..] } | { ok:false, gap } */
export async function answerFact(f, { getJson, now = () => new Date() }) {
  const born = async (name) => { const e = await entryWith(getJson, name, ["P569"]); if (!e) return null; const b = timeParts(kept(e.claims, "P569")[0].mainsnak.datavalue.value); const dc = kept(e.claims, "P570")[0]; return { e, born: b, died: dc ? timeParts(dc.mainsnak.datavalue.value) : null }; };
  if (f.kind === "age") {
    const x = await born(f.subject); if (!x) return { ok: false, gap: "giver_has_none" };
    const t = now(), end = x.died ?? { y: t.getFullYear(), m: t.getMonth() + 1, d: t.getDate(), precision: 11 }, years = yearsBetween(x.born, end);
    const approx = Math.min(x.born.precision, end.precision) < 11 ? "about " : "";
    return { ok: true, names: [x.e.label], text: x.died ? `${x.e.label} was ${approx}${years} at death: born ${sayDate(x.born)}, died ${sayDate(x.died)}.` : `${x.e.label} is ${approx}${years}: born ${sayDate(x.born)}.`,
      cites: [entryGiven(x.e, "P569", `born ${sayDate(x.born)}`), ...(x.died ? [entryGiven(x.e, "P570", `died ${sayDate(x.died)}`)] : [])], working: [`born ${sayDate(x.born)}`, x.died ? `died ${sayDate(x.died)}` : `today is ${sayDate(end)}`, `whole years between: ${years}`] };
  }
  if (f.kind === "compare" || f.kind === "order") {
    const [a, b] = await Promise.all(f.names.map(born)); if (!a || !b) return { ok: false, gap: "giver_has_none" };
    const key = (p) => p.y * 10000 + (p.precision >= 10 ? p.m * 100 : 0) + (p.precision >= 11 ? p.d : 0), ka = key(a.born), kb = key(b.born);
    if (ka === kb || (a.born.y === b.born.y && Math.min(a.born.precision, b.born.precision) < 10)) return { ok: false, gap: "dates_do_not_settle_it" };
    const first = ka < kb ? a : b, second = first === a ? b : a;
    const text = f.kind === "compare" ? `${(f.want === "older" ? first : second).e.label} was ${f.want}: ${first.e.label} was born ${sayDate(first.born)}, ${second.e.label} ${sayDate(second.born)}.`
      : `${(f.before ? ka < kb : ka > kb) ? "Yes" : "No"}. ${a.e.label} was born ${sayDate(a.born)} and ${b.e.label} ${sayDate(b.born)}.`;
    return { ok: true, names: [], text, cites: [entryGiven(a.e, "P569", `born ${sayDate(a.born)}`), entryGiven(b.e, "P569", `born ${sayDate(b.born)}`)], working: [`${a.e.label}: born ${sayDate(a.born)}`, `${b.e.label}: born ${sayDate(b.born)}`, `earlier: ${first.e.label}`] };
  }
  const tries = f.kind === "measure" ? f.tries : [{ prop: f.rel.props[0], say: f.rel.say }];
  const e = await entryWith(getJson, f.subject, tries.map((x) => x.prop)); if (!e) return { ok: false, gap: "giver_has_none" };
  const t = tries.find((x) => x.prop === e.prop);
  let claims = kept(e.claims, e.prop), when = null;
  const dated = (c) => c.qualifiers?.P585?.[0]?.datavalue?.value?.time ?? "";
  if (e.prop === "P1082" || claims[0].mainsnak.datavalue.type === "quantity") { claims = [[...claims].sort((a, b) => (dated(a) < dated(b) ? 1 : -1))[0]]; const d = dated(claims[0]); if (d) when = String(timeParts({ time: d }).y); }
  const v = claims[0].mainsnak.datavalue;
  let values;
  if (v.type === "wikibase-entityid") values = await labels(getJson, claims.map((c) => c.mainsnak.datavalue.value.id).slice(0, 5));
  else if (v.type === "quantity") { const unitId = String(v.value.unit ?? "").split("/").pop(), unit = unitId.startsWith("Q") ? (await labels(getJson, [unitId]))[0] : null; const n = Number(v.value.amount).toLocaleString("en-US", { maximumFractionDigits: 2 }); values = [unit ? `${n} ${unit}${Number(v.value.amount) === 1 ? "" : "s"}` : n]; }
  else if (v.type === "time") values = [sayDate(timeParts(v.value))];
  else values = [String(v.value?.text ?? v.value)];
  if (!values.length) return { ok: false, gap: "giver_has_none" };
  const text = t.say(e.label, listed(values), when);
  return { ok: true, names: v.type === "wikibase-entityid" ? values : [], text: `${text[0].toUpperCase()}${text.slice(1)}`, cites: [entryGiven(e, e.prop, listed(values))], working: [`asked of Wikidata entry ${e.id}: ${e.label}${e.description ? ` (${e.description})` : ""}`, `property ${e.prop} holds: ${listed(values)}`] };
}

/** the opening of the English Wikipedia article for a title: its first sentences, or null (no article, or a page that only lists meanings) */
export async function wikiOpening(getJson, title, sentences, split, take = 1) {
  let j; try { j = await getJson(`https://en.wikipedia.org/w/api.php?${q({ action: "query", prop: "extracts|pageprops", exintro: "1", explaintext: "1", redirects: "1", titles: title, format: "json", origin: "*" })}`); } catch { return null; }
  const page = Object.values(j?.query?.pages ?? {})[0]; if (!page?.extract || page.pageprops?.disambiguation !== undefined) return null;
  const first = split(page.extract.split("\n")[0]).slice(0, take).map((x) => x.trim()).filter(Boolean); if (!first.length) return null;
  return { sentences: first, title: page.title, cite: given("Wikipedia", { id: page.title, url: `https://en.wikipedia.org/wiki/${encodeURIComponent(String(page.title).split(" ").join("_"))}`, quote: first.join(" ") }) };
}
