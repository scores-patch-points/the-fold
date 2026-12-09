// chat/when-world.test.mjs — dates asked in other languages: worked out in the asker's calendar, both readings where two are meant, silent where the question is about something else.
import test from "node:test"; import assert from "node:assert/strict";
import { readWhenIn, digitsOf, sayDate } from "./when-world.mjs";
import { readScriptIn, SANSCRIPT } from "./script-world.mjs";
const reading = await import("../../Zenodotus/native/reading.js").catch(() => null);
const now = new Date("2026-12-08T12:00:00"), day = (y, m, d) => new Date(Date.UTC(y, m - 1, d));
const readers = new Map(), readerFor = async (stem) => readers.get(stem) ?? readers.set(stem, reading ? await reading.rowsOfFor(stem).catch(() => null) : null).get(stem);

const ANSWERS = [
  ["spa", "es", "¿Qué fecha será dentro de 3 semanas?", [day(2026, 12, 29)]], ["spa", "es", "Hace 10 días, ¿qué día era?", [day(2026, 11, 28)]], ["fra", "fr", "Quel jour serons-nous dans 3 semaines ?", [day(2026, 12, 29)]],
  ["deu", "de", "Welcher Tag ist in 3 Wochen?", [day(2026, 12, 29)]], ["rus", "ru", "Какой день будет через 3 недели?", [day(2026, 12, 29)]], ["ita", "it", "Che giorno sarà tra 3 settimane?", [day(2026, 12, 29)]],
  ["jpn", "ja", "3週間後は何日ですか？", [day(2026, 12, 29)]], ["cmn", "zh", "3周后是什么日期？", [day(2026, 12, 29)]], ["arb", "ar", "ما هو التاريخ بعد 3 أسابيع؟", [day(2026, 12, 29)]],
  ["hin", "hi", "3 सप्ताह बाद कौन सी तारीख होगी?", [day(2026, 12, 29)]], ["hin", "hi", "कल कौन सी तारीख थी?", [day(2026, 12, 7)]], ["spa", "es", "¿Qué día es el 03/04/2027?", [day(2027, 4, 3), day(2027, 3, 4)]],
];
const SILENT = [["spa", "¿Qué reunión será dentro de 3 semanas?"], ["spa", "Hace 3 semanas compré un libro."], ["deu", "Was hat er vor 3 Wochen gekauft?"], ["arb", "اشتريت كتابا قبل 3 أسابيع"], ["cmn", "我3周前买了一本书。"]];

test("a date asked in another language is worked out, and said in its calendar", async (t) => {
  for (const [stem, locale, q, days] of ANSWERS) {
    const p = await readerFor(stem); if (!p?.rowsOf) { t.diagnostic(`no reader for ${stem}`); continue; }
    assert.equal(readWhenIn(p.rowsOf(q) ?? [], { stem, rowsOf: p.rowsOf, now })?.text, days.map((d) => sayDate(d, locale)).join(" / "), q);
  }
});
test("a question about something else is left to the chat, in any language", async () => {
  for (const [stem, q] of SILENT) { const p = await readerFor(stem); if (!p?.rowsOf) continue; assert.equal(readWhenIn(p.rowsOf(q) ?? [], { stem, rowsOf: p.rowsOf, now }), null, q); }
});
test("digits of any script are digits", () => { assert.equal(digitsOf("٣"), 3); assert.equal(digitsOf("३१"), 31); assert.equal(digitsOf("2027"), 2027); assert.equal(digitsOf("drei"), null); });
test("a word written in another script, asked in another language", { skip: SANSCRIPT.on ? false : SANSCRIPT.why }, async () => {
  const p = await readerFor("spa"); if (!p?.rowsOf) return;
  assert.equal(readScriptIn(p.rowsOf("¿Cómo se escribe dharma en devanagari?") ?? [], { stem: "spa" })?.text?.startsWith("धर्म"), true);
  assert.equal(readScriptIn(p.rowsOf("Sam escribe en devanagari.") ?? [], { stem: "spa" }), null);
});
