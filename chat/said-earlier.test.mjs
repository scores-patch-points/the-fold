// said-earlier.test.mjs — a later sentence that goes against an earlier one is never taken silently: the earlier one is said, when the later is told and when
// an answer rests on it. The later one is gone by. Controls: another day, thing or one denies nothing. Needs the reader; skips without it.
import { test } from "node:test";
import assert from "node:assert/strict";

let mk = null, why = null;
try {
  const { makeThread } = await import("./thread.mjs");
  mk = () => makeThread({ hl: "http://127.0.0.1:1", know: null, codeRouter: null });
  const th = await mk(); const r = await th.turn("Mina gave Jonathan a book."); if (r.type !== "read") throw new Error(`the reader did not read: ${r.text}`);
} catch (e) { why = String(e?.message ?? e).slice(0, 160); mk = null; }
const T = { skip: mk ? false : `no reader here: ${why}` };
const talk = async (...turns) => { const th = await mk(), out = []; for (const t of turns) out.push((await th.turn(t, { mouth: false })).text); return out; };
const earlier = (reply, sentence) => assert.ok(reply.includes("Earlier you told me") && reply.includes(`“${sentence}”`), reply);

test("denied after it was said: said when told, and again when asked", T, async () => {
  const [, told, yesNo, who] = await talk("Farid watered the plants.", "Farid didn't water the plants.", "Did Farid water the plants?", "Who watered the plants?");
  earlier(told, "Farid watered the plants.");
  assert.ok(yesNo.startsWith("No"), yesNo); earlier(yesNo, "Farid watered the plants.");
  earlier(who, "Farid watered the plants.");
});
test("a verb whose past the reader used to file under another (lend)", T, async () => {
  const [, told] = await talk("Bruno lent me a ladder.", "Bruno did not lend me a ladder.");
  earlier(told, "Bruno lent me a ladder.");
});
test("never, nobody and anything deny too", T, async () => {
  earlier((await talk("Mei has signed the form.", "Mei has never signed the form.")).at(-1), "Mei has signed the form.");
  earlier((await talk("Ines booked the room.", "Nobody booked the room.")).at(-1), "Ines booked the room.");
  earlier((await talk("Pavel repaired the gate.", "Pavel didn't repair anything.")).at(-1), "Pavel repaired the gate.");
});
test("another thing, day or one: nothing is said against it", T, async () => {
  for (const [a, b] of [["Hugo cleaned the kitchen.", "Hugo didn't clean the bathroom."], ["Noor emailed Sam on Friday.", "Noor didn't email Sam on Sunday."], ["Ines booked the room.", "Nobody booked the hall."]]) {
    assert.ok(!(await talk(a, b)).at(-1).includes("Earlier you told me"), `${a} / ${b}`);
  }
});
test("in another language, in the person's own words", T, async () => {
  const [, told, who] = await talk("Louis a réparé la voiture de sa mère.", "Louis n'a pas réparé la voiture de sa mère.", "Qui a réparé la voiture ?");
  assert.ok(told.includes("“Louis a réparé la voiture de sa mère.”"), told);
  assert.ok(who.includes("“Louis n'a pas réparé la voiture de sa mère.”") && who.includes("“Louis a réparé la voiture de sa mère.”"), who);
});
