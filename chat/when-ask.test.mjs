// chat/when-ask.test.mjs — dates and clock questions: what is computed, and what is left alone.
import test from "node:test"; import assert from "node:assert/strict";
import { readWhen, dateIn } from "./when-ask.mjs";
const reading = await import("../../Zenodotus/native/reading.js").catch(() => null);
const reader = reading ? await reading.rowsOfFor("eng").catch(() => null) : null;
const skip = reader ? false : "the English reader is not in this checkout";
const now = new Date("2026-12-08T12:00:00"), rows = (s) => reader.rowsOf(s) ?? [], ask = (s) => readWhen(rows(s), { now });

const ANSWERS = [
  ["What day is it?", "Today is Tuesday."], ["What's today's date?", "The date is December 8, 2026."], ["Hey, what day is it right now?", "Today is Tuesday."],
  ["What day is it in 3 weeks?", "Tuesday, December 29, 2026."], ["In 10 days, what day will it be?", "Friday, December 18, 2026."], ["What was the date 10 days ago?", "Saturday, November 28, 2026."],
  ["What date is two weeks from now?", "Tuesday, December 22, 2026."], ["What was the day before yesterday?", "Sunday, December 6, 2026."],
  ["What day of the week was July 20, 1969?", "July 20, 1969 was a Sunday."], ["What day is March 3?", "March 3, 2026 was a Tuesday."], ["What date is next Friday?", "Friday, December 11, 2026."],
  ["How many days until March 3?", "85 days, to Wednesday, March 3, 2027."], ["How many weeks until the 4th of July?", "29 weeks and 5 days, to Sunday, July 4, 2027."],
];
// each holds a date or time word, and each is about something else
const SILENT = [
  "What was the date of the French Revolution?", "What time did she leave?", "It is the day we met.", "What is the best time to visit?", "What day did we meet?", "How many days until my birthday?",
  "What was the weather on July 20, 1969?", "When is the meeting on March 3?", "What time is the meeting?", "How long did the war last?", "What did I do 3 days ago?", "She arrived on March 3.",
  "What time does the shop open in Paris?", "What is 15% of 80?", "What's the time there at the moment?",
];

test("a date or clock question is worked out", { skip }, () => { for (const [q, a] of ANSWERS) assert.equal(ask(q)?.text, a, q); });
test("a question about something else is left to the chat", { skip }, () => { for (const q of SILENT) assert.equal(ask(q), null, q); });
test("a city that names a time zone is answered in it; another place is a typed gap", { skip }, () => {
  assert.equal(ask("What time is it in Tokyo?").text, `It is ${new Intl.DateTimeFormat("en-US", { hour: "numeric", minute: "2-digit", timeZone: "Asia/Tokyo" }).format(now)} on ${new Intl.DateTimeFormat("en-US", { weekday: "long", month: "long", day: "numeric", timeZone: "Asia/Tokyo" }).format(now)} in Tokyo.`);
  assert.equal(ask("what time is it in tokyo right now")?.text, ask("What time is it in Tokyo?").text);
  assert.equal(ask("What time is it in Boston?").gap, "no_time_zone_for_place");
});
test("a day that does not exist is said, not rolled over", { skip }, () => { assert.equal(ask("What day is February 30, 2027?").gap, "no_such_date"); assert.equal(dateIn(rows("What day is February 30?"), now), null); });
test("dateIn: the one date reader", { skip }, () => {
  const iso = (s) => dateIn(rows(s), now)?.toISOString().slice(0, 10) ?? null;
  assert.equal(iso("What day is March 3?"), "2026-03-03"); assert.equal(iso("What day was 2000-01-01?"), "2000-01-01");
  assert.equal(iso("What day is tomorrow?"), "2026-12-09"); assert.equal(iso("What was the date yesterday?"), "2026-12-07");
  assert.equal(iso("May I ask the day 3 of us met?"), null);
});
