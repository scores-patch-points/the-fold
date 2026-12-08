// native/chat/memory.mjs — WHAT A READER OF THE WHOLE THREAD KEEPS IN MIND, kept as a record and asked like any other source.
//
// A person halfway down a long conversation can say what was told early, what changed since, what they were asked, what they themselves answered and why, and go back to a subject. The fold
// holds the sentences; this holds the CONVERSATION: every turn (what was said, what was replied, what it was about, what it rested on). Questions about the conversation are answered from that
// record by quoting it; a later statement of where someone lives replaces an earlier one and the earlier one is still said as earlier. Nothing is summarised in new words: what comes back is the
// user's sentences and the chat's replies, selected and dated by their turn.
//
// The English reader's declared vocabulary is here (the verbs and nouns by which a conversation is asked about); matching is on the reader's lemmas and marks. Another language has no table: the
// question goes to the ordinary routes.
//
// PURE over its inputs. What would prove it wrong: a quoted turn that was not said; a withdrawn sentence given back as held; an earlier residence given as the present one.

const low = (r) => String(r.lemma ?? r.form ?? "").toLowerCase();
const quote = (s) => `“${s}”`;
const listed = (xs) => (xs.length < 2 ? xs[0] ?? "" : `${xs.slice(0, -1).join(", ")} and ${xs.at(-1)}`);
const first1 = (r) => String(r.feats ?? "").split("|").includes("Person=1");
const second = (r) => String(r.feats ?? "").split("|").includes("Person=2") || low(r) === "u";
// the verbs by which someone lives somewhere, and the preposition that gives the place: "I live in Tacoma", "I moved to Salem" (declared, with the author as giver)
const RESIDES = Object.freeze({ live: ["in", "at", "near"], move: ["to"], reside: ["in", "at"], relocate: ["to"] });
const TELL = new Set(["tell", "say", "mention"]), TALK = new Set(["talk", "discuss", "cover", "chat"]), SUM = new Set(["summarize", "summarise", "recap", "summary"]), ORDINAL = Object.freeze({ first: 0, last: -1, previous: -1, second: 1, third: 2 });

const under = (rows, id) => { const sub = new Set([id]); for (let grew = true; grew;) { grew = false; for (const r of rows) if (sub.has(r.head) && !sub.has(r.id)) { sub.add(r.id); grew = true; } } return rows.filter((r) => sub.has(r.id)).sort((a, b) => a.id - b.id); };

/** makeMemory({ turns }) — `turns` reads the conversation's turns off the log's projection (where.mjs): this module keeps nothing */
/** the words that qualify a noun: everything hung under it that says WHICH one, by the reader's own relations (never its articles, prepositions, copula or punctuation) */
const QUALIFIES = new Set(["nmod", "nmod:poss", "compound", "amod", "nummod", "appos", "flat", "obl"]);
export const qualifiers = (rows, noun) => {
  const out = [], walk = (id) => { for (const r of rows) if (r.head === id && QUALIFIES.has(r.deprel)) { out.push(String(r.lemma ?? r.form ?? "").toLowerCase()); walk(r.id); } };
  walk(noun.id); return out;
};

export function makeMemory({ turns: transcript }) {

  /** where someone lives, in the order it was told: [{ place, sentence, order }] for the speaker (who = null) or a name */
  function residences(parse, held, who = null, refers = null) {
    const out = [];
    for (const p of parse) {
      if (!held(p.order)) continue;
      for (const v of p.rows) {
        const preps = RESIDES[low(v)]; if (!preps || v.upos !== "VERB") continue;
        const subj = p.rows.find((r) => r.head === v.id && String(r.deprel).startsWith("nsubj")); if (!subj || (who ? !(String(subj.form).toLowerCase() === who.toLowerCase() || refers?.(p.order, subj, who)) : !first1(subj))) continue;
        for (const o of p.rows.filter((r) => r.head === v.id && String(r.deprel).startsWith("obl"))) {
          const sub = under(p.rows, o.id), prep = sub.find((r) => r.deprel === "case" && preps.includes(String(r.form).toLowerCase())); if (!prep) continue;
          out.push({ place: sub.filter((r) => r !== prep && r.upos !== "PUNCT").map((r) => r.form).join(" "), sentence: p.text, order: p.order });
        }
      }
    }
    return out;
  }

  /** a thing the user described: "My name is Rosa", "I bought a car. It is red." -> the sentence(s) that say what `noun` is */
  function described(parse, held, noun, { mine = false, asked = [] } = {}) {
    const hits = [];
    for (let i = 0; i < parse.length; i++) {
      const p = parse[i]; if (!held(p.order)) continue;
      // the same noun AND every qualifier the question gave it: "my safe code" is not said by "my locker code", nor row 1 by row 2
      const n = p.rows.find((r) => low(r) === noun && (r.upos === "NOUN" || r.upos === "PROPN") && asked.every((q2) => qualifiers(p.rows, r).includes(q2))); if (!n) continue;
      if (mine && !p.rows.some((r) => (first1(r) && (r.head === n.id || r.deprel === "nsubj")))) continue;
      // said in the same sentence: "the X is Y" / "my X is Y"
      const root = p.rows.find((r) => r.head === 0 && r.upos !== "PUNCT"), isSubject = String(n.deprel).startsWith("nsubj") && p.rows.some((r) => r.head === n.head && r.deprel === "cop");
      const isPredicateOf = root === n && p.rows.some((r) => r.head === n.id && String(r.deprel).startsWith("nsubj"));
      if (isSubject) hits.push({ sentences: [p.text], value: under(p.rows, n.head).filter((r) => r.head === n.head && r !== n && r.deprel !== "cop" && r.upos !== "PUNCT").length ? null : p.rows.find((r) => r.id === n.head)?.form, order: p.order });
      else if (isPredicateOf) { const s = p.rows.find((r) => r.head === n.id && String(r.deprel).startsWith("nsubj")); hits.push({ sentences: [p.text], value: s?.form ?? null, order: p.order }); }
      // or in the sentence after, by "it": the thing just spoken of
      const next = parse[i + 1];
      if (next && held(next.order) && next.rows.some((r) => String(r.form).toLowerCase() === "it" && String(r.deprel).startsWith("nsubj")) && next.rows.some((r) => r.deprel === "cop")) {
        const pred = next.rows.find((r) => r.head === 0 && r.upos !== "PUNCT"); hits.push({ sentences: [p.text, next.text], value: pred?.form ?? null, order: next.order });
      }
    }
    return hits;
  }

  /** answer(rows, ctx) -> a reply, or null when the question is not about the conversation or what was told in it. ctx: { parse, held(order) (told by the user and not withdrawn), mentions(order, name) } */
  function answer(rows, ctx) {
    const turns = transcript(), { parse, held, mentions } = ctx, words = rows.filter((r) => r.upos !== "PUNCT"), has = (set) => words.some((r) => set.has(low(r)) || set.has(String(r.form).toLowerCase()));
    const wh = words.find((r) => ["what", "which", "where", "who", "how"].includes(low(r)));
    const iAm = words.some(first1), youAre = words.some(second), we = words.some((r) => low(r) === "we" || String(r.form).toLowerCase() === "we");
    const aboutAt = words.findIndex((r) => String(r.form).toLowerCase() === "about"), topicWords = aboutAt < 0 ? [] : words.slice(aboutAt + 1).filter((r) => ["PROPN", "NOUN", "PRON"].includes(r.upos));
    const said = parse.filter((p) => held(p.order));
    const reply = (text, extra = {}) => ({ type: "recall", handled: true, text, ...extra });
    const gap = (text, g) => ({ type: "recall", handled: false, gap: g, text });
    const told = (list) => ({ evidence: list.map((p) => ({ order: p.order, text: p.text })) });

    // "how do you know that?" — what the last answer rested on
    if (words.some((r) => low(r) === "how") && words.some((r) => low(r) === "know") && youAre) {
      const t = [...turns].reverse().find((x) => x.handled && x.kind !== "read" && x.kind !== "recall" && (x.cites?.length));
      if (!t) return gap("I haven't answered anything yet that rests on a source.", "nothing_to_source");
      const lines = t.cites.slice(0, 4).map((c) => `${c.label}${c.id ? `, ${c.id}` : ""}${c.quote ? `: ${quote(c.quote)}` : ""}`);
      return reply(`I answered ${quote(t.said)} with ${quote(t.reply)} It rests on ${lines.join("; ")}.`, { cites: t.cites });
    }
    // "summarize what I told you" / "what have I told you (about X)?"
    const summing = words.some((r) => SUM.has(low(r)) && (wh || r.head === 0) && !words.some((s) => s.head === r.id && String(s.deprel).startsWith("nsubj") && !second(s))), askTold = wh && low(wh) === "what" && words.some((r) => TELL.has(low(r)));
    const subjectIs = (test) => words.some((r) => TELL.has(low(r)) && words.some((s) => s.head === r.id && String(s.deprel).startsWith("nsubj") && test(s)));
    if (summing || (askTold && subjectIs(first1))) {
      const aboutMe = topicWords.some(first1), names = topicWords.filter((r) => !first1(r) && !second(r)).map((r) => r.form);
      const list = aboutMe ? said.filter((p) => p.rows.some(first1)) : names.length ? said.filter((p) => names.some((n) => mentions(p.order, n))) : said;
      if (!list.length) return gap(names.length ? `You haven't told me anything about ${listed(names)}.` : "You haven't told me anything yet.", "not_told");
      return reply(`You told me${aboutMe ? ", about yourself" : names.length ? `, about ${listed(names)}` : ""}:\n${list.map((p) => `• ${p.text}`).join("\n")}`, told(list));
    }
    // "what did you say about X?"
    if (askTold && subjectIs(second) && topicWords.length) {
      const want = topicWords.filter((r) => !first1(r) && !second(r)).map((r) => String(r.form).toLowerCase());
      const hits = turns.filter((t) => t.reply && t.kind !== "recall" && t.kind !== "read" && want.every((w) => `${t.said} ${t.reply} ${(t.about ?? []).join(" ")}`.toLowerCase().includes(w)));
      if (!hits.length) return gap(`I haven't said anything about ${listed(want)} in this conversation.`, "not_said");
      return reply(hits.slice(-3).map((t) => `When you asked ${quote(t.said)}, I said: ${t.reply.split("\n")[0]}`).join("\n"), { cites: hits.slice(-3).flatMap((t) => t.cites ?? []) });
    }
    // "what have we talked about?"
    if (wh && words.some((r) => TALK.has(low(r))) && (we || youAre || iAm)) {
      const names = [], seen = new Set();
      for (const t of turns) for (const n of t.about ?? []) { const k = n.toLowerCase(); if (![...seen].some((s) => s.includes(k) || k.includes(s))) { seen.add(k); names.push(n); } }
      const asked = turns.filter((t) => t.kind !== "read" && t.kind !== "recall" && t.said.endsWith("?"));
      if (!turns.length) return gap("We haven't talked about anything yet.", "nothing_yet");
      return reply(`${names.length ? `We've talked about ${listed(names)}. ` : ""}You told me ${said.length} thing${said.length === 1 ? "" : "s"} and asked ${asked.length} question${asked.length === 1 ? "" : "s"}.${asked.length ? `\n${asked.slice(-6).map((t) => `• ${t.said}`).join("\n")}` : ""}`);
    }
    // "what was my first / last question?"
    const qNoun = words.find((r) => low(r) === "question"), ord = words.find((r) => String(r.form).toLowerCase() in ORDINAL);
    if (qNoun && ord && iAm) {
      const asked = turns.filter((t) => t.said.endsWith("?") && t.kind !== "recall"), t = asked.at(ORDINAL[String(ord.form).toLowerCase()]);
      return t ? reply(`Your ${String(ord.form).toLowerCase()} question was ${quote(t.said)} I answered: ${t.reply.split("\n")[0]}`) : gap("You haven't asked that many questions yet.", "not_asked");
    }
    // where someone lives, now or before
    const live = words.find((r) => low(r) === "live" || low(r) === "reside");
    if (wh && low(wh) === "where" && live) {
      const subj = words.find((r) => r.head === live.id && String(r.deprel).startsWith("nsubj")); if (!subj) return null;
      const who = first1(subj) ? null : subj.upos === "PROPN" ? subj.form : undefined; if (who === undefined) return null;
      const homes = residences(parse, held, who, ctx.refers); if (!homes.length) return null;
      const before = words.some((r) => ["before", "previously", "earlier"].includes(low(r))), now = homes.at(-1), was = homes.slice(0, -1).reverse().find((h) => h.place !== now.place);
      if (!was && !before && !words.some((r) => ["now", "currently"].includes(low(r)))) return null;   // one home only: the fold's own answer stands
      if (before) return was ? reply(`Before ${now.place}, in ${was.place}: you told me ${quote(was.sentence)} and later ${quote(now.sentence)}`, told([was, now].map((h) => ({ order: h.order, text: h.sentence })))) : gap(`You've only told me about ${now.place}.`, "not_told");
      return reply(`In ${now.place}. You told me ${quote(now.sentence)}${was ? ` That replaces ${was.place}, which you told me earlier.` : ""}`, told([{ order: now.order, text: now.sentence }]));
    }
    // "what is my name?", "what color is my car?" — a thing the user described
    if (wh && ["what", "which"].includes(low(wh)) && words.some((r) => r.deprel === "cop")) {
      const things = words.filter((r) => r.upos === "NOUN" && words.some((d) => d.head === r.id && (d.deprel === "det" && String(d.form).toLowerCase() === "the" || (d.deprel === "nmod:poss" && first1(d)))));
      const thing = things.at(-1); if (!thing) return null;
      const mine = words.some((d) => d.head === thing.id && d.deprel === "nmod:poss" && first1(d)), hits = described(parse, held, low(thing), { mine, asked: qualifiers(rows, thing) });
      if (!hits.length) return null;
      const h = hits.at(-1);
      return reply(`${h.value ? `${h.value[0].toUpperCase()}${h.value.slice(1)}. ` : ""}You told me ${h.sentences.map(quote).join(" and then ")}`, told(h.sentences.map((s) => ({ order: parse.find((p) => p.text === s)?.order ?? null, text: s }))));
    }
    return null;
  }

  return { answer, residences, described };
}
