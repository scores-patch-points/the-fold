// chat/when-world.mjs — DATE AND CLOCK QUESTIONS IN ANY LANGUAGE THE READER HOLDS. Languages and cultures write dates differently, so nothing about either is written here.
//
// A LANGUAGE'S WORDS ARE LEARNED FROM ITS GIVERS BY READING THEM WITH ITS OWN READER. CLDR's own phrases ("dentro de 3 semanas", "3周后") are parsed, and the unit and the words
// that mark past and future are what the reader makes of them; the words for "date", "day", "week", "time" are Wikidata's (data/date-words.json); month and weekday names are
// CLDR's, in the Gregorian calendar and the others; "after", "before", "date", number words and the words that only ask ("tell", "please", "which") are also English Wiktionary's translations. The message is then matched on the reader's lemmas and tags, never on the sentence.
//
// WHERE A MESSAGE COULD MEAN TWO DATES, BOTH ARE SAID: a numeric date whose day-month order differs by culture, a word that is yesterday and tomorrow alike ("कल") with no tense
// to settle it. A culture's own calendar is given beside the Gregorian date where CLDR names one (Thai, Persian). Nothing is picked quietly.
//
// WHAT IT DOES NOT DO YET, each a silence and not a guess: counting until or since a date, city names written in other languages,
// an "after" or "before" that no source gives and no verb tense settles,
// and idioms like "quinze jours" for two weeks (it computes the days said and says the other reading).
// The English parser is when-ask.mjs: folding it into this one is owed.
import fs from "node:fs";
import path from "node:path";
import { priorJson } from "../../Zenodotus/native/the-fold/prior-source.mjs";

const DAY = 86400000;
const WORDS = JSON.parse(fs.readFileSync(path.join(import.meta.dirname, "data", "date-words.json"), "utf8"));
const CONTENT = new Set(["NOUN", "PROPN", "NUM", "VERB", "ADJ"]);
const UNITS = ["day", "week", "month", "year", "hour", "minute"];
const OTHER_CALENDARS = ["islamic-umalqura", "persian", "hebrew"];
// DECLARED, with no giver yet: where a count of days is a set phrase for a longer span. Both readings are said, so a wrong entry only adds a line.
const SET_SPANS = Object.freeze({ fr: { 8: 7, 15: 14 }, es: { 8: 7, 15: 14 }, it: { 8: 7, 15: 14 }, pt: { 15: 14 }, de: { 8: 7 } });
// the zero of each script's decimal digits (Unicode): Arabic-Indic, Persian, Devanagari, Bengali, Gurmukhi, Gujarati, Oriya, Tamil, Telugu, Kannada, Malayalam, Thai, Lao, Tibetan, Myanmar, Khmer, full width
const ZEROS = [0x30, 0x660, 0x6f0, 0x966, 0x9e6, 0xa66, 0xae6, 0xb66, 0xbe6, 0xc66, 0xce6, 0xd66, 0xe50, 0xed0, 0xf20, 0x1040, 0x17e0, 0xff10];

// matched without accents, vowel points or the Devanagari dot: sources and typists differ in writing them
const MARK = (c) => (c >= 0x300 && c <= 0x36f) || (c >= 0x64b && c <= 0x65f) || c === 0x670 || c === 0x93c;
const low = (s) => { let o = ""; for (const ch of String(s ?? "").toLocaleLowerCase().normalize("NFD")) if (!MARK(ch.codePointAt(0))) o += ch; return o.normalize("NFC"); };
const lemmaOf = (r) => low(r.lemma || r.form);
export const localeOf = (stem) => Intl.getCanonicalLocales(stem)[0];
const utc = (y, m, d) => { const x = new Date(Date.UTC(2000, m, d)); x.setUTCFullYear(y, m, d); return x; };

/** a whole number written in any script's digits, or null */
export function digitsOf(text) {
  let n = 0, any = false;
  for (const ch of String(text)) {
    const c = ch.codePointAt(0), zero = ZEROS.find((z) => c >= z && c <= z + 9);
    if (zero === undefined) return null;
    n = n * 10 + (c - zero); any = true;
  }
  return any ? n : null;
}

const part = (d, locale, options, type) => new Intl.DateTimeFormat(locale, { timeZone: "UTC", ...options }).formatToParts(d).find((p) => p.type === type)?.value ?? "";
const fullDate = (d, locale, calendar = "gregory") => new Intl.DateTimeFormat(locale, { dateStyle: "full", timeZone: "UTC", calendar }).format(d);
/** the date as this culture would say it: Gregorian, with its own calendar beside it where it keeps another */
export function sayDate(d, locale) {
  const l = new Intl.Locale(locale).maximize(), own = (l.getCalendars?.() ?? l.calendars ?? ["gregory"])[0];
  return own === "gregory" ? fullDate(d, locale) : `${fullDate(d, locale)} (${new Intl.DateTimeFormat(locale, { dateStyle: "long", timeZone: "UTC", calendar: own }).format(d)})`;
}

const VOCABS = new Map();
/** vocabularyFor(stem, rowsOf) → what this language's givers say, as its own reader reads it */
export function vocabularyFor(stem, rowsOf) {
  if (VOCABS.has(stem)) return VOCABS.get(stem);
  const locale = localeOf(stem), read = (s) => (rowsOf(s) ?? []).filter((r) => r.upos !== "PUNCT" && r.upos !== "SYM");
  const units = new Map(), past = new Set(), future = new Set();
  const rtf = new Intl.RelativeTimeFormat(locale, { numeric: "always" });
  // a count of each plural kind: the unit's word changes with it (Arabic says "يومًا" after 20)
  for (const unit of UNITS) for (const n of [1, 2, 3, 5, 11, 21, 100]) for (const sign of [1, -1]) {
    const ws = read(rtf.format(sign * n, unit)), i = ws.findIndex((r) => digitsOf(r.form) !== null), head = [ws[i + 1], ws[i - 1]].find((r) => r?.upos === "NOUN");
    for (const k of head ? [lemmaOf(head), low(head.form)] : []) if (!units.has(k)) units.set(k, unit);
    for (const r of ws) if (digitsOf(r.form) === null && r !== head) (sign > 0 ? future : past).add(lemmaOf(r));
  }
  const counts = priorJson(`pos-${stem}.json`)?.forms ?? {};
  const often = (w) => Object.values(counts[w] ?? {}).reduce((a, b) => a + b, 0);
  const wkt = WORDS.wiktionary.languages[locale.split("-")[0]] ?? WORDS.wiktionary.languages[stem] ?? {};
  // of a phrase ("después de", "के बाद") the word that says it is the rarer one
  const say = (phrase) => low(String(phrase).split(" ").filter(Boolean).sort((a, b) => often(a) - often(b))[0] ?? "");
  for (const w of wkt.after ?? []) if (say(w)) future.add(say(w));
  for (const w of wkt.before ?? []) if (say(w)) past.add(say(w));
  const pastOnly = new Set([...past].filter((x) => !future.has(x) && !units.has(x))), futureOnly = new Set([...future].filter((x) => !past.has(x) && !units.has(x)));
  const auto = new Intl.RelativeTimeFormat(locale, { numeric: "auto" });
  const nearby = new Map();   // "mañana" → [1]; "pasado mañana" → [2]; "कल" → [-1, 1]. A phrase is matched whole, the longest first
  for (const k of [-2, -1, 0, 1, 2]) { const phrase = auto.format(k, "day"); if ([...phrase].some((c) => digitsOf(c) !== null)) continue;
    const ws = read(phrase); if (!ws.length) continue;
    for (const key of new Set([ws.map(lemmaOf).join(" "), ws.map((r) => low(r.form)).join(" ")])) { const had = nearby.get(key) ?? []; nearby.set(key, had.includes(k) ? had : [...had, k]); } }
  const asked = new Map();
  const names = new Intl.DisplayNames(locale, { type: "dateTimeField" });
  const field = { day: names.of("day"), weekday: names.of("weekday"), time: names.of("hour"), week: names.of("weekOfYear"), month: names.of("month"), year: names.of("year") };
  const given = WORDS.languages[locale.split("-")[0]] ?? {};
  for (const w of wkt.date ?? []) if (!String(w).includes(" ")) { asked.set(low(w), "date"); const ws = read(w); if (ws.length === 1) asked.set(lemmaOf(ws[0]), "date"); }
  for (const kind of ["date", "day", "weekday", "week", "time", "month", "year"]) for (const word of [field[kind], ...(given[kind] ?? [])].filter(Boolean)) {
    const ws = read(word); if (ws.length === 1 && !asked.has(lemmaOf(ws[0]))) asked.set(lemmaOf(ws[0]), kind);
  }
  // the words that only ask: "tell", "know", "please", "what", "which" (English Wiktionary's translations)
  const frame = new Set();
  for (const w of WORDS.wiktionary.frame[locale.split("-")[0]] ?? WORDS.wiktionary.frame[stem] ?? []) { if (say(w)) frame.add(say(w)); const ws = read(w); if (ws.length === 1) frame.add(lemmaOf(ws[0])); }
  const numbers = new Map(Object.entries(WORDS.wiktionary.numbers[locale.split("-")[0]] ?? WORDS.wiktionary.numbers[stem] ?? {}).map(([w, n]) => [low(w), n]));
  const months = new Map(), weekdays = new Map();
  for (let i = 0; i < 12; i++) { const d = utc(2001, i, 15);
    for (const name of [part(d, locale, { month: "long" }, "month"), part(d, locale, { month: "short" }, "month"), part(d, locale, { day: "numeric", month: "long" }, "month")]) { const k = low(name).split(".").join(""); if (k && digitsOf(k) === null) months.set(k, { calendar: "gregory", index: i }); } }
  for (const calendar of OTHER_CALENDARS) for (let k = 0; k < 400; k += 29) { const d = new Date(Date.UTC(2026, 0, 1) + k * DAY), name = low(part(d, locale, { calendar, month: "long" }, "month"));
    if (name && digitsOf(name) === null && !months.has(name)) months.set(name, { calendar, name }); }
  for (let i = 0; i < 7; i++) weekdays.set(low(part(utc(2023, 0, 1 + i), locale, { weekday: "long" }, "weekday")), i);
  // a word the treebank ever tags as a helper is one of the language's "be", "have" and modals, whatever this parser tagged it here
  const helper = (w) => ((counts[w] ?? counts[low(w)])?.AUX ?? 0) > 0;
  const vocab = { stem, locale, units, pastOnly, futureOnly, nearby, asked, months, weekdays, helper, frame, numbers, unitsKnown: units.size > 0 };
  VOCABS.set(stem, vocab);
  return vocab;
}

/** what the rows say, in this language's terms: { found, accounts, offset, near, dates, asked, asks } */
export function partsOf(rows, vocab) {
  const ws = (rows ?? []).filter((r) => r.upos !== "PUNCT" && r.upos !== "SYM" || digitsOf(r.form) !== null);
  const key = (r) => (r ? lemmaOf(r) : ""), used = new Set();
  const numberOf = (r) => digitsOf(r.form) ?? vocab.numbers.get(low(r.form)) ?? vocab.numbers.get(key(r)) ?? null;
  const unitOf = (r) => (r ? vocab.units.get(key(r)) ?? vocab.units.get(low(r.form)) : undefined);
  let offset = null;
  for (let i = 0; i < ws.length && !offset; i++) {
    const n = numberOf(ws[i]); if (n === null) continue;
    let at = [i + 1, i - 1].find((j) => unitOf(ws[j]) !== undefined), fused = 0;
    // a script written without spaces may keep the unit and its marker as one word ("周后")
    if (at === undefined) for (const [unit] of vocab.units) { const rest = ws[i + 1] && low(ws[i + 1].form).startsWith(unit) ? low(ws[i + 1].form).slice(unit.length) : "";
      if (vocab.futureOnly.has(rest) || vocab.pastOnly.has(rest)) { at = i + 1; fused = vocab.futureOnly.has(rest) ? 1 : -1; break; } }
    if (at === undefined) continue;
    const around = ws.slice(Math.max(0, Math.min(i, at) - 3), Math.max(i, at) + 4).filter((r) => r !== ws[i] && r !== ws[at]);
    const back = around.filter((r) => vocab.pastOnly.has(key(r)) || vocab.pastOnly.has(low(r.form))), ahead = around.filter((r) => vocab.futureOnly.has(key(r)) || vocab.futureOnly.has(low(r.form)));
    const tense = (rows ?? []).map((r) => String(r.feats ?? "")).find((f) => f.includes("Tense=Past") || f.includes("Tense=Fut")) ?? "";
    // which way: the phrase's own marker, else the verb's tense. With neither, the language's way of saying it is not held here, and that is a silence: two dates would be a guess
    const sign = fused || (back.length && !ahead.length ? -1 : ahead.length && !back.length ? 1 : tense.includes("Tense=Past") ? -1 : tense.includes("Tense=Fut") ? 1 : 0);
    const unit = unitOf(ws[at]) ?? [...vocab.units].find(([u]) => low(ws[at].form).startsWith(u))?.[1];
    if (!sign) continue;
    offset = { n: sign * n, count: n, unit };
    // a word beside the offset that stands between the number and its unit's marker ("بعد", "बाद", "de") is part of it
    const beside = around.filter((r) => r.upos === "ADP");
    for (const r of [ws[i], ws[at], ...back, ...ahead, ...beside]) used.add(r.id);
  }
  let near = null;
  for (let len = 3; len > 0 && !near; len--) for (let i = 0; i + len <= ws.length && !near; i++) {
    const span = ws.slice(i, i + len), hit = vocab.nearby.get(span.map(key).join(" ")) ?? vocab.nearby.get(span.map((r) => low(r.form)).join(" "));
    if (hit && !span.some((r) => used.has(r.id))) { near = hit; for (const r of span) used.add(r.id); }
  }
  let date = null;
  for (let i = 0; i < ws.length && !date; i++) {
    const month = vocab.months.get(low(ws[i].form).split(".").join("")) ?? vocab.months.get(key(ws[i])); if (!month) continue;
    const dayAt = [i - 1, i - 2, i + 1].find((j) => { const n = ws[j] ? digitsOf(ws[j].form) : null; return n !== null && n >= 1 && n <= 31; }); if (dayAt === undefined) continue;
    const year = ws.slice(i + 1).find((r) => r !== ws[dayAt] && (digitsOf(r.form) ?? 0) > 31);
    date = { ...month, d: digitsOf(ws[dayAt].form), y: year ? digitsOf(year.form) : null };
    for (const r of [ws[i], ws[dayAt], year].filter(Boolean)) used.add(r.id);
  }
  // 03/04/2027: which is the day depends on whose date it is
  let numeric = null;
  for (const r of ws) { const cut = String(r.form).split(String(r.form).includes("/") ? "/" : "."); if (cut.length !== 3) continue; const [a, b, y] = cut.map(digitsOf);
    if (a === null || b === null || y === null || y < 1000) continue; numeric = { a, b, y }; used.add(r.id); break; }
  // in a script without spaces the asked word sits inside the question word ("何日")
  const unspaced = (w) => [...w].some((c) => c.codePointAt(0) >= 0x3040 && c.codePointAt(0) <= 0x9fff);
  // only a question word fused to it: "何日" is "what" and "day", "再来週" is not "what" and "week"
  const within = (r) => unspaced(r.form) ? [...vocab.asked].find(([w]) => unspaced(w) && low(r.form).endsWith(w) && vocab.frame.has(low(r.form).slice(0, -w.length)))?.[1] : undefined;
  const asked = ws.filter((r) => !used.has(r.id) && (vocab.asked.has(key(r)) || vocab.asked.has(low(r.form)) || within(r)));
  for (const r of asked) used.add(r.id);
  const asks = (rows ?? []).some((r) => String(r.feats ?? "").includes("PronType=Int") || ["?", "？", "؟"].includes(r.form) || vocab.frame.has(key(r)));
  return { ws, offset, near, date, numeric, asked: asked.map((r) => vocab.asked.get(key(r)) ?? vocab.asked.get(low(r.form)) ?? within(r)), used, asks };
}

function shift(today, now, { n, unit }) {
  if (unit === "hour" || unit === "minute") { const at = new Date(now.getTime() + n * (unit === "hour" ? 3600000 : 60000)); return { at, date: utc(at.getFullYear(), at.getMonth(), at.getDate()) }; }
  if (unit === "day" || unit === "week") return { date: new Date(today.getTime() + n * (unit === "week" ? 7 : 1) * DAY) };
  const months = today.getUTCMonth() + n * (unit === "year" ? 12 : 1), y = today.getUTCFullYear() + Math.floor(months / 12), m = ((months % 12) + 12) % 12;
  return { date: utc(y, m, Math.min(today.getUTCDate(), utc(y, m + 1, 0).getUTCDate())) };
}

/** the Gregorian day that another calendar calls <month> <d> [<y>]: the next such day, found by walking */
function inCalendar({ calendar, name, d, y }, today, locale) {
  for (let k = y === null ? 0 : -20000; k < (y === null ? 800 : 20000); k++) {
    const g = new Date(today.getTime() + k * DAY);
    if (low(part(g, locale, { calendar, month: "long" }, "month")) !== name) continue;
    if (digitsOf(part(g, locale, { calendar, day: "numeric" }, "day")) !== d) continue;
    if (y !== null && digitsOf(part(g, locale, { calendar, year: "numeric" }, "year")) !== y) continue;
    return g;
  }
  return null;
}

/**
 * readWhenIn(rows, { stem, rowsOf, now }) → null (not a date question this is sure of) or { ok, kind, text, cite } | { ok: false, gap, text }
 */
export function readWhenIn(rows, { stem, rowsOf, now = new Date() }) {
  const vocab = vocabularyFor(stem, rowsOf);
  if (!vocab.unitsKnown) return null;
  const p = partsOf(rows, vocab), { locale } = vocab;
  const sure = p.offset || p.near || p.date || p.numeric || p.asked.length;
  if (!p.asks || !sure) return null;
  // every content word is part of what was read, or only asks. Where a count or a date was read, a verb may carry the question ("¿qué día cae…?", "ça tombe quand"),
  // so long as no unread noun or name hangs from it: "¿qué día compró el libro hace 3 semanas?" is about the book
  const asksOnly = (r) => String(r.feats ?? "").includes("PronType=Int") || vocab.helper(r.form) || vocab.helper(r.lemma) || vocab.frame.has(lemmaOf(r)) || vocab.frame.has(low(r.form));
  const unread = p.ws.filter((r) => !p.used.has(r.id) && CONTENT.has(r.upos) && !asksOnly(r));
  const carries = (v) => !!(p.offset || p.date || p.numeric || p.near?.some((k) => k !== 0)) && v.upos === "VERB" && !p.ws.some((r) => r.head === v.id && !p.used.has(r.id) && ["NOUN", "PROPN"].includes(r.upos));
  if (unread.some((r) => !carries(r))) return null;
  const today = utc(now.getFullYear(), now.getMonth(), now.getDate());
  const cite = { label: "the calendar", quote: "", id: `CLDR ${process.versions.cldr}; date words from Wikidata and Wiktionary, ${WORDS.retrieved}` };
  const answer = (kind, text) => ({ ok: true, kind, text, cite: { ...cite, quote: text } });
  const time = (at) => new Intl.DateTimeFormat(locale, { timeStyle: "short" }).format(at);

  if (p.offset) {
    if (!p.asked.length) return null;
    const to = shift(today, now, p.offset);
    if (!Number.isFinite(to.date.getTime())) return null;
    if (to.at && p.asked.includes("time")) return answer("offset", `${time(to.at)}, ${sayDate(to.date, locale)}`);
    const span = SET_SPANS[locale.split("-")[0]]?.[p.offset.count];
    const other = p.offset.unit === "day" && span ? ` / ${sayDate(shift(today, now, { n: Math.sign(p.offset.n) * span, unit: "day" }).date, locale)} (${new Intl.NumberFormat(locale, { style: "unit", unit: "day", unitDisplay: "long" }).format(span)})` : "";
    return answer("offset", `${sayDate(to.date, locale)}${other}`);
  }
  if (p.numeric) {
    const read = (m, d) => { const x = utc(p.numeric.y, m - 1, d); return x.getUTCMonth() === m - 1 && x.getUTCDate() === d ? x : null; };
    const both = [...new Set([read(p.numeric.b, p.numeric.a), read(p.numeric.a, p.numeric.b)].filter(Boolean).map((x) => x.getTime()))].map((t) => new Date(t));
    if (!both.length) return { ok: false, kind: "named", gap: "no_such_date", text: `${p.numeric.a}/${p.numeric.b}/${p.numeric.y}` };
    return answer("named", both.map((x) => sayDate(x, locale)).join(" / "));
  }
  if (p.date) {
    if (p.date.calendar !== "gregory") { const g = inCalendar(p.date, today, locale); return g ? answer("named", sayDate(g, locale)) : null; }
    const x = utc(p.date.y ?? today.getUTCFullYear(), p.date.index, p.date.d);
    return x.getUTCDate() === p.date.d ? answer("named", sayDate(x, locale)) : null;
  }
  if (p.near) {
    let days = p.near;
    if (days.length > 1) {   // one word for yesterday and tomorrow: the verb's tense settles it, or both are said
      const tense = (rows ?? []).map((r) => String(r.feats ?? "")).find((f) => f.includes("Tense=Past") || f.includes("Tense=Fut"));
      if (tense) days = days.filter((k) => (tense.includes("Tense=Past") ? k < 0 : k > 0));
    }
    return answer("near", days.map((k) => sayDate(new Date(today.getTime() + k * DAY), locale)).join(" / "));
  }
  return answer("now", p.asked.includes("time") ? time(now) : sayDate(today, locale));
}
