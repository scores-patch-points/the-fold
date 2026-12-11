// chat/when-ask.mjs — DATES AND CLOCK QUESTIONS, computed from the reader's rows. A date is worked out, never generated.
//
// THE FAILURE (2026-12-08): the clock answered any question that held "day", "time" or "date" beside "the" or "it". "What was the date of the French Revolution?" got today's date,
// "What day of the week was July 20, 1969?" got today's weekday, "What time is it in Tokyo?" got this computer's time.
//
// THE RULE: this answers only when EVERY content word of the question (noun, name, number, verb, adjective) belongs to the date it reads. One word more ("the French Revolution",
// "did she leave", "my birthday") and it returns null, so the chat reads the question as it reads any other. Nothing here is a pattern over the sentence: it walks the rows.
//
// Pure: no IO, no model, no network. The calendar's month and weekday names are CLDR's (Intl), time zones are the platform's IANA list, number words are the reader's own organ.
// English rows only: another language never reaches this.
import { wordsToNumber } from "../../Zenodotus/native/adapters/text/numeral-words.js";

const DAY = 86400000;
const named = (options, dates) => dates.map((d) => new Intl.DateTimeFormat("en-US", { ...options, timeZone: "UTC" }).format(d).toLowerCase());
const monthDates = Array.from({ length: 12 }, (_, m) => new Date(Date.UTC(2001, m, 1)));
const MONTHS = new Map([...named({ month: "long" }, monthDates).map((n, i) => [n, i]), ...named({ month: "short" }, monthDates).map((n, i) => [n, i])]);
const WEEKDAYS = new Map(named({ weekday: "long" }, Array.from({ length: 7 }, (_, i) => new Date(Date.UTC(2023, 0, 1 + i)))).map((n, i) => [n, i]));   // 1 January 2023 was a Sunday
const UNITS = new Set(["day", "week", "month", "year", "hour", "minute"]);
const ASKED = ["date", "day", "time", "year", "month"];   // what the clock can say: the year and the month are the date's own parts ("what year is it?" went unread, 2026-12-10, and the model answered it with a greeting)
const CONTENT = new Set(["NOUN", "PROPN", "NUM", "VERB", "ADJ"]);
// the words that frame a date question without saying what it is about
const FRAME = new Set(["day", "date", "time", "week", "today", "now", "moment", "current", "local", "exact", "right", "be", "have", "know", "tell", "get", "do", "fall", "many", "long", "much"]);
const PRONOUNS = new Set(["what", "which", "it", "you", "u", "i", "me", "that", "there", "we"]);

const low = (r) => String(r.lemma || r.form).toLowerCase();
const form = (r) => String(r.form).toLowerCase();
const punct = (r) => [..."?？.,!;:()\"“”'‘’"].includes(r.form);

function numberOf(r) {
  let s = form(r).split(",").join("");
  for (const end of ["st", "nd", "rd", "th"]) if (s.length > end.length && s.endsWith(end)) { const n = Number(s.slice(0, -end.length)); if (Number.isInteger(n)) return n; }
  if (s !== "" && Number.isFinite(Number(s))) return Number(s);
  return wordsToNumber(s);
}

// calendar days are held as UTC midnights, so no clock change moves one
const utc = (y, m, d) => { const x = new Date(Date.UTC(2000, m, d)); x.setUTCFullYear(y, m, d); return x; };
const say = (d) => new Intl.DateTimeFormat("en-US", { weekday: "long", year: "numeric", month: "long", day: "numeric", timeZone: "UTC" }).format(d);
const sayShort = (d) => new Intl.DateTimeFormat("en-US", { year: "numeric", month: "long", day: "numeric", timeZone: "UTC" }).format(d);
const monthOf = (d) => new Intl.DateTimeFormat("en-US", { month: "long", timeZone: "UTC" }).format(d);
const weekdayOf = (d) => new Intl.DateTimeFormat("en-US", { weekday: "long", timeZone: "UTC" }).format(d);
const clockOf = (d, zone) => new Intl.DateTimeFormat("en-US", { hour: "numeric", minute: "2-digit", ...(zone ? { timeZone: zone } : {}) }).format(d);
const plural = (n, unit) => `${n.toLocaleString("en-US")} ${unit}${n === 1 ? "" : "s"}`;

/** the first calendar date the rows name → { ids, y|null, m, d } or { ids, weekday, which } or null */
function mentionIn(ws) {
  // 2027-03-03, kept as one word by one parser and cut at either hyphen by another: the run of digits and hyphens is read as one
  const digits = (r) => form(r) !== "" && [...form(r)].every((c) => "0123456789-".includes(c));
  for (let i = 0; i < ws.length; i++) {
    if (!digits(ws[i]) || (i && digits(ws[i - 1]))) continue;
    let j = i; while (ws[j + 1] && digits(ws[j + 1])) j++;
    const parts = ws.slice(i, j + 1).map(form).join("").split("-").map(Number);
    if (parts.length === 3 && parts.every((n) => Number.isInteger(n) && n > 0) && parts[0] > 31) return { ids: ws.slice(i, j + 1).map((r) => r.id), y: parts[0], m: parts[1] - 1, d: parts[2] };
  }
  for (let i = 0; i < ws.length; i++) {
    if (!MONTHS.has(form(ws[i])) || ["AUX", "VERB"].includes(ws[i].upos)) continue;   // "may" and "march" read as verbs are no months
    const dayish = (r) => { const n = r ? numberOf(r) : null; return Number.isInteger(n) && n >= 1 && n <= 31 ? n : null; };
    let at = null;   // "July 20", then "4 July", then "4th of July"
    if (dayish(ws[i + 1]) !== null) at = i + 1; else if (dayish(ws[i - 1]) !== null) at = i - 1; else if (form(ws[i - 1] ?? { form: "" }) === "of" && dayish(ws[i - 2]) !== null) at = i - 2;
    if (at === null) continue;
    const year = ws.slice(i + 1).find((r) => r !== ws[at] && Number.isInteger(numberOf(r)) && numberOf(r) > 31);
    return { ids: [ws[i].id, ws[at].id, ...(year ? [year.id] : [])], y: year ? numberOf(year) : null, m: MONTHS.get(form(ws[i])), d: dayish(ws[at]) };
  }
  const w = ws.findIndex((r) => WEEKDAYS.has(form(r)));
  if (w >= 0) { const which = ["next", "last", "this"].includes(low(ws[w - 1] ?? { form: "" })) ? ws[w - 1] : null;
    return { ids: [ws[w].id, ...(which ? [which.id] : [])], weekday: WEEKDAYS.get(form(ws[w])), which: which ? low(which) : null }; }
  return null;
}

/**
 * dateIn(rows, now) → the day the rows name, as a Date at UTC midnight, or null. An ISO date, a month name with a day (no year said = this year), "tomorrow", "yesterday"; an
 * impossible day is null. This is the one date reader: the clock route and the replies in other languages both ask it.
 */
export function dateIn(rows, now = new Date()) {
  const ws = (Array.isArray(rows) ? rows : []).filter((r) => !punct(r)), today = utc(now.getFullYear(), now.getMonth(), now.getDate());
  // "the day after tomorrow" and "the day before yesterday" are two days off, not one
  const t = ws.findIndex((r) => form(r) === "tomorrow"), y = ws.findIndex((r) => form(r) === "yesterday");
  const near = t >= 0 ? (form(ws[t - 1] ?? { form: "" }) === "after" ? 2 : 1) : y >= 0 ? (form(ws[y - 1] ?? { form: "" }) === "before" ? -2 : -1) : 0;
  if (near) return new Date(today.getTime() + near * DAY);
  const m = mentionIn(ws);
  if (!m || m.weekday !== undefined) return null;
  return resolve({ ...m, y: m.y ?? today.getUTCFullYear() }, today, false).date ?? null;
}

/**
 * dateStated(rows) → the calendar day the rows STATE IN FULL (a year said: "March 5, 2027", "2027-03-05"), as a Date at UTC midnight, or null. A day with no year is not a stated
 * date here ("March 5" is this year's only because dateIn fills it in), and neither is a weekday or "tomorrow": a sentence read as a SOURCE must carry its own date (route.mjs).
 */
export function dateStated(rows) {
  const m = mentionIn((Array.isArray(rows) ? rows : []).filter((r) => !punct(r)));
  if (!m || m.weekday !== undefined || m.y === null) return null;
  return resolve(m, utc(m.y, m.m, m.d), false).date ?? null;
}

/** the date a mention names, from today → { date } or { gap, text } */
function resolve(mention, today, past) {
  if (mention.weekday !== undefined) {
    const ahead = (mention.weekday - today.getUTCDay() + 7) % 7, back = (today.getUTCDay() - mention.weekday + 7) % 7;
    const back1 = mention.which === "last" || (mention.which === null && past);
    return { date: new Date(today.getTime() + (back1 ? -(back || 7) : mention.which === "next" ? ahead || 7 : ahead) * DAY) };
  }
  const exists = (y) => { const x = utc(y, mention.m, mention.d); return x.getUTCMonth() === mention.m && x.getUTCDate() === mention.d ? x : null; };
  const monthName = new Intl.DateTimeFormat("en-US", { month: "long", timeZone: "UTC" }).format(utc(2000, mention.m, 1));
  if (mention.y !== null) { const x = exists(mention.y); return x ? { date: x } : { gap: "no_such_date", text: `There is no ${monthName} ${mention.d}, ${mention.y}.` }; }
  // no year said and none filled in (a count "until" or "since"): the nearest one in that direction (up to eight years on, for 29 February)
  for (let k = 0; k <= 8; k++) { const x = exists(today.getUTCFullYear() + (past ? -k : k)); if (x && (past ? x <= today : x >= today)) return { date: x }; }
  return { gap: "no_such_date", text: `There is no ${monthName} ${mention.d}.` };
}

/** "3 weeks ago", "in 10 days", "two weeks from now", "tomorrow", "the day before yesterday" → { ids, n, unit } or null */
function offsetIn(ws) {
  const at = (w) => ws.findIndex((r) => form(r) === w);
  const t = at("tomorrow"), y = at("yesterday");
  if (t >= 0) { const after = form(ws[t - 1] ?? { form: "" }) === "after"; return { ids: [ws[t].id], n: after ? 2 : 1, unit: "day" }; }
  if (y >= 0) { const before = form(ws[y - 1] ?? { form: "" }) === "before"; return { ids: [ws[y].id], n: before ? -2 : -1, unit: "day" }; }
  for (let i = 1; i < ws.length; i++) {
    const unit = low(ws[i]); if (!UNITS.has(unit)) continue;
    const prev = ws[i - 1], n = ["a", "an"].includes(form(prev)) ? 1 : numberOf(prev); if (n === null || !Number.isFinite(n)) continue;
    const before = form(ws[i - 2] ?? { form: "" }), next = form(ws[i + 1] ?? { form: "" }), after = form(ws[i + 2] ?? { form: "" }), anchor = ["now", "today"].includes(after);
    const sign = next === "ago" || (next === "before" && anchor) || next === "earlier" ? -1 : before === "in" || next === "later" || (["from", "after"].includes(next) && anchor) ? 1 : 0;
    if (!sign) continue;
    return { ids: [prev.id, ws[i].id], n: sign * n, unit };
  }
  return null;
}

function shift(now, today, { n, unit }) {
  if (unit === "hour" || unit === "minute") { const at = new Date(now.getTime() + n * (unit === "hour" ? 3600000 : 60000)); return { at, date: utc(at.getFullYear(), at.getMonth(), at.getDate()) }; }
  if (unit === "day" || unit === "week") return { date: new Date(today.getTime() + n * (unit === "week" ? 7 : 1) * DAY) };
  const months = today.getUTCMonth() + n * (unit === "year" ? 12 : 1), y = today.getUTCFullYear() + Math.floor(months / 12), m = ((months % 12) + 12) % 12;
  const last = utc(y, m + 1, 0).getUTCDate(), d = today.getUTCDate();
  return { date: utc(y, m, Math.min(d, last)), clamped: d > last };
}

const zoneCities = () => new Map([...Intl.supportedValuesOf("timeZone").map((z) => [z.split("/").pop().split("_").join(" ").toLowerCase(), z]), ["utc", "UTC"]]);
let CITIES = null;

/** every content word is part of the frame or of what was read, and nobody else is spoken of */
const onlyAbout = (ws, ids) => { const used = new Set(ids);
  return ws.every((r) => used.has(r.id) || UNITS.has(low(r)) || (!CONTENT.has(r.upos) || FRAME.has(low(r))) && (r.upos !== "PRON" || PRONOUNS.has(low(r)))); };

/** what this parser recognises in the rows, whether or not it can answer: { found, accounts: [row ids] } */
export function whenParts(rows) {
  const ws = (Array.isArray(rows) ? rows : []).filter((r) => !punct(r));
  const mention = mentionIn(ws), offset = offsetIn(ws), asked = ws.filter((r) => ASKED.includes(low(r)) || (UNITS.has(low(r)) && !offset?.ids.includes(r.id)));
  const found = { ...(asked.length ? { asked: asked.map(low) } : {}), ...(mention ? { date: mention.weekday !== undefined ? { weekday: mention.weekday, which: mention.which } : { y: mention.y, m: mention.m + 1, d: mention.d } } : {}), ...(offset ? { offset: { n: offset.n, unit: offset.unit } } : {}) };
  // frame words count only beside something of this parser's own: "it is" alone is nobody's date
  const own = [...asked.map((r) => r.id), ...(mention?.ids ?? []), ...(offset?.ids ?? [])];
  return { found: own.length ? found : null, accounts: own.length ? [...own, ...ws.filter((r) => FRAME.has(low(r))).map((r) => r.id)] : [] };
}

/**
 * readWhen(rows, { now }) → null (not a date question this can be sure of) or
 *   { ok: true, kind, text, cite: { label, quote } } | { ok: false, kind, gap, text }
 */
export function readWhen(rows, { now = new Date() } = {}) {
  const all = Array.isArray(rows) ? rows : [], ws = all.filter((r) => !punct(r));
  if (!ws.length) return null;
  const has = (...f) => ws.some((r) => f.includes(form(r)));
  const asks = all.some((r) => r.form === "?" || r.form === "？") || has("what", "which", "how", "tell");
  if (!asks) return null;
  const past = has("was", "were", "did", "had"), today = utc(now.getFullYear(), now.getMonth(), now.getDate());
  const asked = ASKED.find((w) => ws.some((r) => low(r) === w));
  const clock = { label: "this computer's clock", quote: now.toString() };
  const calendar = (date) => ({ label: "the calendar", quote: say(date), id: `ICU ${process.versions.icu}` });
  const reply = (kind, text, cite) => ({ ok: true, kind, text, cite });

  // HOW LONG BETWEEN: "how many days until March 3", "how long since 4 July 1776"
  const link = ws.find((r) => ["until", "till", "since", "before", "to"].includes(form(r)));
  if (has("how") && link && (has("long") || (has("many") && ws.some((r) => UNITS.has(low(r)))))) {
    const mention = mentionIn(ws.slice(ws.indexOf(link) + 1));
    if (!mention || !onlyAbout(ws, mention.ids)) return null;
    const since = form(link) === "since", got = resolve(mention, today, since);
    if (got.gap) return { ok: false, kind: "count", ...got };
    const days = Math.round((got.date - today) / DAY) * (since ? -1 : 1);
    if (days < 0) return { ok: false, kind: "count", gap: "wrong_direction", text: since ? `${say(got.date)} has not come yet.` : `${say(got.date)} is already past.` };
    const weeks = ws.some((r) => low(r) === "week"), left = days % 7;
    const span = weeks ? `${plural(Math.floor(days / 7), "week")}${left ? ` and ${plural(left, "day")}` : ""}` : plural(days, "day");
    return reply("count", since ? `${span} since ${say(got.date)}.` : `${span}, to ${say(got.date)}.`, clock);
  }

  // FROM NOW: "what day is it in 3 weeks", "what was the date 10 days ago"
  const off = offsetIn(ws);
  if (off) {
    // the thing asked for must be said outside the offset: in "what did I do 3 days ago" the only "day" is the offset's own
    const wanted = ASKED.find((w) => ws.some((r) => low(r) === w && !off.ids.includes(r.id)));
    if (!wanted || !onlyAbout(ws, off.ids)) return null;
    const to = shift(now, today, off);
    if (!Number.isFinite(to.date.getTime())) return { ok: false, kind: "offset", gap: "no_such_date", text: "That is further than the calendar goes." };
    if (to.at && wanted === "time") return reply("offset", `${clockOf(to.at)}, ${say(to.date)}.`, clock);
    const text = wanted === "year" ? String(to.date.getUTCFullYear()) : wanted === "month" ? monthOf(to.date) : wanted === "day" && ws.some((r) => low(r) === "week" && !off.ids.includes(r.id)) ? weekdayOf(to.date) : say(to.date);
    return reply("offset", `${text}.${to.clamped ? " (That month is shorter, so this is its last day.)" : ""}`, clock);
  }

  // A NAMED DATE: "what day of the week was July 20, 1969", "what date is next Friday"
  const mention = mentionIn(ws);
  if (mention) {
    if (!asked || asked === "time" || asked === "year" || asked === "month" || !onlyAbout(ws, mention.ids)) return null;
    const got = resolve(mention.weekday === undefined ? { ...mention, y: mention.y ?? today.getUTCFullYear() } : mention, today, past);
    if (got.gap) return { ok: false, kind: "named", ...got };
    const verb = got.date < today ? "was" : got.date > today ? "will be" : "is";
    const old = got.date.getUTCFullYear() < 1583 ? " (counted on today's Gregorian calendar)" : "";
    return reply("named", mention.weekday !== undefined ? `${say(got.date)}.` : `${sayShort(got.date)} ${verb} a ${weekdayOf(got.date)}${old}.`, calendar(got.date));
  }

  // "the time there" is the time wherever was just spoken of, which is not read here
  if (!asked || past || has("there")) return null;

  // ELSEWHERE: "what time is it in Tokyo"
  const inAt = ws.findIndex((r) => form(r) === "in");
  if (inAt >= 0 && (asked === "year" || asked === "month")) return null;   // the year "in Tokyo" is not read here
  if (inAt >= 0) {
    const after = []; for (const r of ws.slice(inAt + 1)) { if (FRAME.has(low(r))) break; after.push(r); }
    CITIES ??= zoneCities();
    // a city of the zone list is a place however it was typed or tagged (the reader tags a lowercase "tokyo" as a determiner); anything else must be a name to be refused as a place
    let place = [], zone = null;
    for (let n = Math.min(after.length, 3); n > 0 && !zone; n--) { zone = CITIES.get(after.slice(0, n).map(form).join(" ")) ?? null; if (zone) place = after.slice(0, n); }
    if (!zone) { for (const r of after) { if (!["PROPN", "ADJ", "NOUN"].includes(r.upos)) break; place.push(r); } if (!place.some((r) => r.upos === "PROPN")) return null; }
    if (!onlyAbout(ws, place.map((r) => r.id))) return null;
    const name = zone && zone !== "UTC" ? zone.split("/").pop().split("_").join(" ") : place.map((r) => r.form).join(" ");
    if (!zone) return { ok: false, kind: "zone", gap: "no_time_zone_for_place", text: `I can tell the time in cities that name a time zone, such as Tokyo or New York. ${name} is not one of them.` };
    const there = new Intl.DateTimeFormat("en-US", { weekday: "long", month: "long", day: "numeric", timeZone: zone }).format(now);
    return reply("zone", asked === "time" ? `It is ${clockOf(now, zone)} on ${there} in ${name}.` : `It is ${there} in ${name}.`, { ...clock, id: `time zone rules ${process.versions.tz}` });
  }

  // NOW, HERE: nothing in the question but the question
  if (!has("it", "today", "now", "the") || !onlyAbout(ws, [])) return null;
  // "what day of the year is it?" asks for a number this does not work out: a year or a month beside another thing asked is left alone
  const part = ["year", "month"].find((u) => has(u)); if (part && asked !== part) return null;
  const text = asked === "year" ? `It is ${now.getFullYear()}.` : asked === "month" ? `It is ${monthOf(today)}.` : asked === "day" ? `Today is ${now.toLocaleDateString("en-US", { weekday: "long" })}.` : asked === "time" ? `It is ${clockOf(now)}.` : `The date is ${now.toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" })}.`;
  return { ...reply("now", text, clock), asked };
}
