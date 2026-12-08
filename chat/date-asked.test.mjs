// date-asked.test.mjs — a date the question names is the one answered: "what day of the week is January 1, 2027?" was answered "Today is Tuesday."
import { test } from "node:test";
import assert from "node:assert/strict";
import { dateIn } from "./thread.mjs";

const rows = (s) => s.split(" ").map((form) => ({ form }));
const now = new Date("2026-12-08T12:00:00");
const day = (s) => dateIn(rows(s), now)?.toISOString().slice(0, 10) ?? null;

test("a named date is read", () => {
  assert.equal(day("What day of the week is January 1 , 2027 ?"), "2027-01-01");
  assert.equal(day("Which day was 14 July 1789 ?"), "1789-07-14");
  assert.equal(day("What day is March 3rd ?"), "2026-03-03");
  assert.equal(day("What is the date tomorrow ?"), "2026-12-09");
});
test("no date, or no such date: nothing", () => {
  assert.equal(day("What day is it ?"), null);
  assert.equal(day("What day is February 30 ?"), null);
  assert.equal(day("What day may the meeting be ?"), null);
  assert.equal(dateIn([{ form: "May", upos: "AUX" }, { form: "3" }], now), null);
});
