// thread-lang.test.mjs: the chat answers in another language with a UD parser, from its own fold; a language with none stays a typed gap; English is unchanged.
// Measured on a fresh preregistered set in eval/lang-chat/RESULTS-LANG-CHAT.md (32 of 35, 0 wrong, control 0); these are the regression tests of the wiring. Skipped where the reader's priors are absent.
import test from "node:test"; import assert from "node:assert/strict";
let makeLangThread = null, makeThread = null, why = null;
try { ({ makeLangThread } = await import("./thread-lang.mjs")); ({ makeThread } = await import("./thread.mjs")); const t = await makeLangThread({ lang: "fra" }); if (t.gap) throw new Error(JSON.stringify(t.gap)); } catch (e) { why = String(e?.message ?? e).slice(0, 100); }
const T = { skip: why ? `no reader here: ${why}` : false };
const mk = () => makeThread({ hl: "http://127.0.0.1:1", know: null, codeRouter: null, now: () => new Date("2026-11-29T10:00:00") });

test("French, German and Spanish: the asked role is filled by the span that holds it, read off the parser's own question mark", T, async () => {
  for (const [lang, doc, qs] of [
    ["fra", "Julie a envoyé une lettre à Marc. Marc a ouvert la lettre.", [["Qui a envoyé une lettre à Marc ?", "Julie"], ["Qui a ouvert la lettre ?", "Marc"]]],
    ["deu", "Anna schrieb einen Brief. Tom las den Brief.", [["Wer schrieb einen Brief?", "Anna"], ["Wer las den Brief?", "Tom"]]],
    ["spa", "Pablo escribió un poema. Ana leyó el poema.", [["¿Quién escribió un poema?", "Pablo"], ["¿Quién leyó el poema?", "Ana"]]],
  ]) {
    const th = await makeLangThread({ lang }); await th.say(doc);
    for (const [q, want] of qs) { const a = await th.ask(q); assert.equal(a.type, "answer", `${lang}: ${q}`); assert.equal(a.text, want, `${lang}: ${q}`); assert.ok(a.evidence[0].address, "the answer carries the byte address of its sentence"); }
  }
});

test("control built to fail: the same question asked of another document's fold answers nothing right", T, async () => {
  const a = await makeLangThread({ lang: "fra" }), b = await makeLangThread({ lang: "fra" });
  await a.say("Julie a envoyé une lettre à Marc."); await b.say("Paul a écrit un poème.");
  assert.equal((await a.ask("Qui a envoyé une lettre à Marc ?")).text, "Julie");
  const r = await b.ask("Qui a envoyé une lettre à Marc ?"); assert.notEqual(r.text, "Julie"); assert.equal(r.type, "unread");
});

test("what is not answered is a typed gap, never a guess: a yes/no question, a question over an unread fold, a language with no parser", T, async () => {
  const th = await makeLangThread({ lang: "fra" });
  assert.equal((await th.ask("Qui a écrit ?")).gap, "no_answer", "nothing read yet");
  await th.say("Paul a écrit un poème.");
  assert.equal((await th.ask("Paul a-t-il écrit un poème ?")).gap, "no_question_word");
  const none = await makeLangThread({ lang: "ell" }); assert.equal(none.gap.gap, "no_codec");
  await assert.rejects(() => makeLangThread({ lang: "eng" }), /English has the full thread/);
});

test("the thread hands a message the gate places in French to its French fold; English is answered as before; Russian (catalogued, not built here) and Greek (no codec) stay a typed gap, each with its own reason", T, async () => {
  const th = await mk();
  assert.equal((await th.turn("Mina gave Jonathan a book.")).type, "read");
  assert.equal((await th.turn("Marie a donné un livre à Pierre.")).type, "read");
  const fr = await th.turn("Qui a donné un livre à Pierre ?"); assert.equal(fr.type, "answer"); assert.equal(fr.text, "Marie"); assert.equal(fr.trace[0].language, "fra");
  assert.match((await th.turn("Who gave Jonathan a book?")).text, /Mina/, "English is answered from the English fold, untouched by the French one");
  assert.equal((await th.turn("Привет, как дела?")).gap, "codec_not_vendored");
});

test("an answer never repeats what the question names: the German object question that was answered wrong is now a typed gap, and the subject questions still answer", T, async () => {
  const th = await makeLangThread({ lang: "deu" }); await th.say("Maria gab Peter ein Buch. Peter las das Buch.");
  const r = await th.ask("Was gab Maria Peter?"); assert.equal(r.type, "unread"); assert.equal(r.gap, "no_answer");   // the parser tags "Was" as the subject and fuses "Maria Peter"; before the guard this answered "Maria"
  assert.equal((await th.ask("Wer gab Peter ein Buch?")).text, "Maria"); assert.equal((await th.ask("Wer las das Buch?")).text, "Peter");
});
