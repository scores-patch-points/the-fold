// Who gave what: the plain words for a reply's sources and steps. No screen, no network, and no reading of language: it looks only
// at the fields the engine sends (labels, ids, links, tool names, gap names).
// Every source is named in full. Where the engine did not name one precisely, that is said, and nothing is filled in.

const words = (s) => String(s ?? "").split("_").join(" ");
export const webUrl = (u) => { try { const x = new URL(String(u)); return x.protocol === "https:" || x.protocol === "http:" ? x : null; } catch { return null; } };
const language = (code) => { try { return new Intl.DisplayNames(["en"], { type: "language" }).of(code); } catch { return code; } };
const tail = (u) => { const part = u.pathname.split("/").filter(Boolean).pop() ?? ""; try { return decodeURIComponent(part).split("_").join(" "); } catch { return part; } };

// the sources that are this computer or the program itself, by the label the engine gives them
const LOCAL = {
  "the clock": ["computed", "this computer’s clock"],
  "this computer's clock": ["computed", "this computer’s clock"],
  "the calendar": ["computed", "calendar arithmetic on this computer"],
  "arithmetic": ["computed", "the reader’s own arithmetic (plus, minus, times, divide)"],
  "janus kinship": ["computed", "janus’s family rules, applied to what you told me"],
  "the epistemic reasoner": ["computed", "the puzzle reasoner, which tries every possible case"],
  "my own description": ["own", "the fold’s description of itself, written into the program"],
};

/** an address without the place inside the file: a person reads a title and a quote, never a byte range (the engine writes it after "#b") */
const placeless = (s) => String(s).split("#b")[0];

/** one cite → { kind: "told" | "looked" | "computed" | "own", name, short?, named, record? } */
export function nameCite(c) {
  const label = String(c?.label ?? "").trim(), id = String(c?.id ?? "").trim(), u = webUrl(c?.url);
  if (label === "what you told me") return { kind: "told", name: "you, in this chat", named: true };
  if (LOCAL[label]) return { kind: LOCAL[label][0], name: id ? `${LOCAL[label][1]} (${id})` : LOCAL[label][1], named: true };
  if (label.startsWith("the corpus")) return { kind: "looked", local: true, named: true, name: label };   // the title; where in which file is kept for the deepest level (the record)
  if (label.startsWith("mathjs ")) return { kind: "computed", name: `${label}, a calculator library on this computer${id ? ` (${id})` : ""}`, short: label, named: true };
  if (label.startsWith("sanscript ")) return { kind: "computed", name: `${label}, a script conversion library on this computer${id ? ` (${id})` : ""}`, short: label, named: true };
  if (label.endsWith("'s prompt") || label.endsWith("’s prompt")) {
    const who = label.slice(0, -"'s prompt".length);
    return { kind: "own", persona: true, named: !!id, name: id ? `the published prompt ${id} (${who})` : `the persona prompt of ${who} (the engine did not say which file)` };
  }
  const host = u?.hostname ?? "", sub = host.split(".")[0];
  if (host.endsWith(".wiktionary.org")) {
    const entry = id || tail(u), open = entry.lastIndexOf(" ("), part = open > 0 && entry.endsWith(")") ? entry.slice(open) : "";
    return { kind: "looked", name: `${language(sub)} Wiktionary, entry “${part ? entry.slice(0, open) : entry}”${part}`, named: true };
  }
  if (host.endsWith(".wikipedia.org")) {
    const [article, ...section] = (id || tail(u)).split(" · ");
    return { kind: "looked", name: `${language(sub)} Wikipedia, article “${article}”${section.length ? `, section “${section.join(" · ")}”` : ""}`, named: true };
  }
  if (host === "www.wikidata.org" || host === "wikidata.org") {
    const [item, ...props] = (id || tail(u)).split(" ");
    return { kind: "looked", record: true, name: `Wikidata, item ${item}${props.length ? `, property ${props.join(" ")}` : ""}`, named: true };
  }
  if (label.startsWith("the dictionary")) return { kind: "looked", named: false, name: `a dictionary lookup (the engine did not say which dictionary entry${label.includes("kaikki") ? "; it read the kaikki.org extract" : ""})` };
  if (u) return { kind: "looked", name: `${label || host}${id ? `, ${placeless(id)}` : ""} (${host})`, named: !!label };
  if (!label) return { kind: "looked", name: "a source the engine did not name", named: false };
  if (!id) return { kind: "looked", name: `${label} (the engine did not say which page or entry)`, named: false };
  return { kind: "looked", name: `${label}, ${placeless(id)}`, named: true };
}

/** the number (from 1) of the user's message that holds this exact sentence, looking back from the reply */
function messageHolding(history, text) {
  let n = 0, found = null;
  for (const m of history) if (m.role === "user") { n++; if (String(m.text).includes(text)) found = { n, message: m.text }; }
  return found;
}

/**
 * Every source a reply rests on, each with the original texts that came with it.
 * → [{ key, kind, name, short, named, record, url, id, label, retrieved, license, texts: [{ key, text, order, asked, where }] }]
 */
export function sourcesOf(reply, { question = null, history = [] } = {}) {
  const list = []; let n = 0;
  const source = (s) => { const made = { key: `s${list.length}`, texts: [], ...s }; list.push(made); return made; };
  const addText = (s, text, more = {}) => {
    const t = String(text ?? ""); if (!t.trim()) return null;
    const have = s.texts.find((x) => x.text === t);
    if (have) { Object.entries(more).forEach(([k, v]) => { if (v !== undefined && v !== null) have[k] = v; }); return have; }
    const made = { key: `t${n++}`, text: t, ...more }; if (s.kind === "told") made.where = messageHolding(history, t);
    s.texts.push(made); return made;
  };
  let you = null;
  const told = () => (you ??= source({ kind: "told", name: "you, in this chat", named: true }));

  const cites = (reply.cites ?? []).map((c) => {
    const info = nameCite(c);
    const s = info.kind === "told" ? told() : source({ ...info, url: webUrl(c.url)?.href ?? null, id: c.id ?? null, label: c.label ?? null, retrieved: c.retrieved ?? null, license: c.license ?? null, raw: c });
    if (c.quote) addText(s, c.quote, { record: !!info.record });
    return { cite: c, s };
  });
  for (const e of reply.evidence ?? []) {
    if (!e.given) { addText(told(), e.text, { order: e.order }); continue; }
    // a giver's sentence belongs to a cite only when that is certain: the engine said which, the quote holds it, or only one cite carries that giver's name
    const said = e.cite === undefined || e.cite === null ? null : typeof e.cite === "number" ? cites[e.cite] : cites.find((x) => x.cite.id === (e.cite.id ?? e.cite) && (!e.cite.url || x.cite.url === e.cite.url));
    const holding = cites.filter((x) => String(x.cite.quote ?? "").includes(e.text));
    const same = cites.filter((x) => x.cite.label === e.given);
    const hit = said ?? (holding.length === 1 ? holding[0] : same.length === 1 ? same[0] : null);
    if (hit) { if (!String(hit.cite.quote ?? "").includes(e.text)) addText(hit.s, e.text, { order: e.order }); continue; }
    const key = `given:${e.given}`;
    const s = list.find((x) => x.group === key) ?? source({ group: key, kind: e.given.endsWith("'s prompt") ? "own" : "looked", named: false, name: `${e.given} (the engine did not say which page this sentence is from)` });
    addText(s, e.text, { order: e.order });
  }
  if (reply.calc) {
    if (!list.some((s) => s.kind === "computed")) source(nameCite({ label: reply.calc.by }));
    if (question) addText(told(), question, { asked: true });
  }
  if (reply.kind === "read" && question) addText(told(), question, { order: reply.facts?.[0]?.order });
  return list;
}

export const shorten = (text, max = 90) => {
  const t = String(text ?? "").split("\n").join(" "); if (t.length <= max) return t;
  const cut = t.slice(0, max), at = cut.lastIndexOf(" ");
  return `${cut.slice(0, at > max / 2 ? at : max)}…`;
};

const LOOKUP_TOOLS = ["define", "facts", "/define", "/person", "/wiki", "/search", "/hunt", "/relation", "/life"];

/** the one line under an answer → { tag, kind, parts: [string | { source, text } | { all, text }] } */
export function originOf(reply, sources) {
  const of = (kind) => sources.filter((s) => s.kind === kind);
  const looked = of("looked"), told = of("told"), computed = of("computed"), own = of("own");
  const ref = (s, text = s.name) => ({ source: s, text });
  const named = (xs, max = 2) => {
    const out = []; const shown = xs.slice(0, max);
    shown.forEach((s, i) => { if (i) out.push(i === shown.length - 1 && xs.length <= max ? " and " : "; "); out.push(ref(s)); });
    if (xs.length > max) out.push(" and ", { all: xs, text: `${xs.length - max} more` });
    return out;
  };
  const yours = (s) => { const t = s.texts.find((x) => !x.asked) ?? s.texts[0]; return t ? [ref(s, `“${shorten(t.text, 80)}”`), s.texts.length > 1 ? ` and ${s.texts.length - 1} more of your sentences` : ""] : [ref(s)]; };
  const say = (kind, tag, ...parts) => ({ kind, tag, parts: parts.flat().filter((p) => p !== "") });

  if (reply.mode === "creative") return say("own", "Creative", "Past what you told me, this is made up.");
  if (reply.error) return say("none", "Error", "Something went wrong while answering, so there is no source to show.");
  if (reply.calc) return say("computed", "Computed", "From the sum in your message, by ", computed[0] ? ref(computed[0], computed[0].short ?? computed[0].name) : reply.calc.by);
  if (reply.kind === "read") {
    if (!told[0]) return say("told", "Told by you", "Read from what you sent.");
    return say("told", "Told by you", reply.facts?.length ? "Noted from your message: " : "I read your message and found no action to hold: ", yours(told[0]));
  }
  // a reply that could not answer names what it rests on like any other, and says nothing about itself where there is nothing to name
  if (reply.handled === false && !looked.length && !told.length && !computed.length && !own.length) return say("none", "");
  if (looked.length && told.length) return say("looked", "You and a lookup", "From what you told me, and from ", named(looked));
  if (looked.length) return say("looked", "Looked up", named(looked));
  if (told.length) return say("told", "Told by you", yours(told[0]));
  if (computed.length) return say("computed", "Computed", "Worked out by ", named(computed));
  if (own.length) return say("own", own[0].persona ? "Persona" : "Built in", "From ", named(own));
  if (reply.kind === "smalltalk" || reply.kind === "social") return say("none", "Chat", "A greeting or remark, so there is nothing to cite.");
  return say("none", "No source", "No source came with this reply.");
}

/** THE ONE LABEL OF A REPLY: what kind of thing it is, in a word, so it is never a guess whose words these are. Pure: it reads only the fields the engine sends (kind, handled, voice, own, from, cites, calc, layers, gap)
 *  and the sources already worked out from them. → { kind, tag, detail } or null.
 *    Computed             a program worked it out (the clock, a sum): no model, no source text
 *    Quoted               a sentence of a source, as the source has it (Wikipedia, Wikidata, a page): named
 *    Your notes           a record or file of the person's own (a model may have worded it: said so)
 *    You told me          what the person said, played back or noted
 *    Model's own words    the small model talking; nothing behind it is checked
 *    I don't know         the chat could not answer, and says why
 *    The chat's own words the chat's own fixed words (a greeting, its help, a question back): no model, no source */
export function labelOf(reply, sources = []) {
  if (!reply || reply.error) return null;
  const of = (k) => sources.filter((s) => s.kind === k), looked = of("looked"), told = of("told"), computed = of("computed");
  const named = (xs) => xs[0]?.name ?? null, from = reply.from ?? named(looked);
  if (reply.calc || reply.kind === "calculation" || reply.kind === "time") return { kind: "computed", tag: "Computed", detail: named(computed) ?? reply.calc?.by ?? "by a program, not a model" };
  if (reply.kind === "read") return { kind: "told", tag: "You told me", detail: "noted, not checked" };
  if (reply.gap === "model_did_not_answer") return { kind: "gap", tag: "The model did not answer", detail: reply.model ?? null };   // the model the person picked failed; nothing else spoke in its place
  if (reply.handled === false && told.length) return { kind: "told", tag: "You told me", detail: "played back; it does not answer the question directly" };   // the words are yours, not an answer
  if (reply.handled === false) return { kind: "gap", tag: "I don't know", detail: reply.gap ? gapWords(reply.gap) : null };
  if (reply.voice === "model") return reply.own && reply.layers?.prosified ? { kind: "own", tag: "Your notes", detail: `${from ?? "your source"}, worded by ${reply.model ?? "the model"} and checked against the record` } : { kind: "model", tag: "Model's own words", detail: "not checked against any source" };
  if (reply.own) return { kind: "own", tag: "Your notes", detail: from };
  if (looked.length && told.length) return { kind: "looked", tag: "Quoted + you told me", detail: named(looked) };
  if (looked.length) return { kind: "looked", tag: "Quoted", detail: from };
  if (told.length) return { kind: "told", tag: "You told me", detail: "played back" };
  if (["self", "help", "social", "smalltalk", "request", "door", "clarify", "meta", "fragment", "correction", "language"].includes(reply.kind)) return { kind: "chat", tag: "The chat's own words", detail: "no model, no source" };
  return { kind: "none", tag: "No source", detail: null };
}

const GAPS = {
  no_answer: "nothing I found answers it", relation_not_attested: "the sources mention the names, but no sentence says how they are related",
  several_fill_the_void: "more than one answer fits and nothing settles which", nothing_fills_the_void: "nothing I read fills it in",
  unknown_referent: "I don’t know who or what that is", no_definition: "no source I can reach defines it", giver_has_none: "the source holds no such fact",
  not_told: "you haven’t told me", the_text_does_not_say: "what you told me doesn’t say", no_antecedent: "I can’t tell who or what the pronoun means",
  pronoun_open: "more than one person could be meant", needs_more: "the question needs more detail", near_verbs_differ: "similar verbs say different things, so I didn’t pick one",
  rate_limited: "a source asked me to slow down", source_rate_limited: "a source asked me to slow down", door_unreachable: "a source could not be reached", door_off: "that tool is switched off",
  fragment_unclear: "I couldn’t tell what you meant", act_open: "I wasn’t sure what kind of message it was", act_unread: "I couldn’t tell what kind of message it was",
  no_codec: "I have no reader for that language", codec_not_vendored: "the reader for that language is not installed here", no_language: "I couldn’t tell what language it is", language_not_english: "that is not a language this chat reads",
  not_in_persona_prompt: "the persona’s prompt doesn’t say", no_identity_in_prompt: "the persona’s prompt has no sentence saying who it is",
  nothing_more: "there is nothing more to read", no_article: "Wikipedia has no such article", no_match: "the search matched nothing", no_such_person: "Wikidata has no such person",
};
export const gapWords = (gap) => GAPS[gap] ?? words(gap);

const ACTS = {
  question: "I read your message as a question.", statement: "I read your message as something you’re telling me.", read: "I read your message as something you’re telling me.",
  calculation: "I read your message as a sum to work out.", request: "I read your message as a request.", social: "I read your message as a greeting or remark.",
  door: "I read your message as a command.", puzzle: "I read your message as a puzzle.", correction: "I read your message as a correction.",
  fragment: "I read your message as a few words with no sentence around them.", unread: "I could not read your message.",
};
const ROLES = { agent: "who did it", patient: "what it was done to", recipient: "to whom", instrument: "with what", source: "from where", locus: "where", time: "when", cause: "why", purpose: "what for", participant: "also involved" };
const LIFE = { birth: "birth", death: "death", writing: "notable works" };

/** what happened, in plain words and in order; built only from what the reply records */
export function plainSteps(reply, sources) {
  const steps = [], looked = sources.filter((s) => s.kind === "looked");
  const bySite = (end) => looked.filter((s) => webUrl(s.url)?.hostname.endsWith(end)).map((s) => s.name);
  const act = ACTS[reply.acts?.working]; if (act) steps.push(act);
  const other = (reply.trace ?? []).find((t) => t.step === "language" && t.language && t.language !== "eng");
  if (other) steps.push(`The message looked like ${language(other.language)}.`);
  // the persona that was on, and whether this answer came out of its prompt: said on every reply made while one was on
  const persona = !reply.personaOn ? null : `The persona “${reply.personaOn.label}” was on. ${sources.some((s) => s.persona) ? "This answer comes from its published prompt." : "It did not change this answer."}`;
  if (reply.kind === "read") {
    for (const f of reply.facts ?? []) steps.push(`Noted ${f.neg ? "that something did not happen" : "an action"}, “${f.action}”${f.roles?.length ? `: ${f.roles.map((r) => `${ROLES[r.role] ?? r.role}, ${r.text}`).join("; ")}` : ""}.`);
    if (!reply.facts?.length) steps.push("Found no action in it to hold.");
    if (persona) steps.push(persona);
    return steps;
  }
  const tools = reply.tools ?? [];
  let recalled = false;
  for (const t of tools) {
    const a = t.args ?? {}, arg = String(a.args ?? ""), failed = String(t.result ?? "").startsWith("gap: ") ? ` It had no answer: ${gapWords(String(t.result).slice(5))}.` : "";
    const [head, ...rest] = arg.split(" of "), whom = rest.join(" of ");
    if (t.name === "recall") {
      if (recalled) continue; recalled = true;
      const mine = (reply.evidence ?? []).some((e) => !e.given);
      const further = tools.some((x) => LOOKUP_TOOLS.includes(x.name));
      steps.push(mine ? "Looked through what you’ve told me and found the sentence that answers it." : further ? "Looked through what you’ve told me. Nothing there answers it, so I looked further." : reply.handled === false ? "Looked through what you’ve told me and found no answer there." : "Looked through what you’ve told me.");
    }
    else if (t.name === "calculate") steps.push(reply.calc ? `Worked out ${reply.calc.expression} = ${reply.calc.value} with ${reply.calc.by}.` : `Worked out ${a.expression ?? "the sum"}.`);
    else if (t.name === "define" || t.name === "/define") {
      const found = bySite(".wiktionary.org");
      steps.push(`Looked up the word “${a.word ?? arg}”${found.length ? ` in ${found.join(" and ")}` : ""}.${failed}`);
    }
    else if (t.name === "facts") steps.push(`Asked Wikidata about “${a.about ?? ""}”.`);
    else if (t.name === "/person") steps.push(`Asked Wikidata who “${arg}” is.${failed}`);
    else if (t.name === "/life") { const [event, ask] = head.split(" "); steps.push(`Asked Wikidata for ${ask === "what" ? "the" : ask === "where" ? "the place of" : "the date of"} ${LIFE[event] ?? event} of ${whom}.${failed}`); }
    else if (t.name === "/relation") steps.push(`Asked Wikidata who is listed as the ${head} of ${whom}.${failed}`);
    else if (t.name === "/hunt") steps.push(`Read Wikipedia pages looking for a sentence that answers it (searched for “${arg}”).${failed}`);
    else if (t.name === "/search") steps.push(`Searched Wikipedia for “${arg}”.${failed}`);
    else if (t.name === "/wiki") steps.push(`Read the Wikipedia article on “${arg}”.${failed}`);
    else if (t.name === "/clock") steps.push("Checked this computer’s clock.");
    else if (t.name === "persona.ask") steps.push(`Looked in the persona’s prompt for an answer (asked of it as “${a.question}”).`);
    else if (t.name === "/kin") steps.push(`Applied janus’s family rules to what you told me.${failed}`);
    else if (t.name === "/reason") steps.push(`Worked through the possible readings of the puzzle.${failed}`);
    else if (t.name === "/calc") steps.push(`Worked out the sum.${failed}`);
    else steps.push(`Used the tool “${t.name}”.${failed}`);
  }
  // an article a reply cites without a tool of its own naming it (an opening read beside another lookup) is still said
  const pages = bySite(".wikipedia.org");
  if (pages.length && !tools.some((t) => ["/wiki", "/hunt", "/search"].includes(t.name))) steps.push(`Read from ${pages.join(" and ")}.`);
  if (persona) steps.push(persona);
  for (const w of reply.working ?? []) steps.push(`${String(w)[0]?.toUpperCase() ?? ""}${String(w).slice(1)}.`);
  if ((reply.trace ?? []).some((t) => t.step === "smalltalk" || t.step === "social")) steps.push("Replied in kind. Nothing needed looking up.");
  if (reply.handled === false) steps.push(`Stopped without an answer: ${gapWords(reply.gap ?? "no_answer")}.`);
  else if (!["smalltalk", "social"].includes(reply.kind)) steps.push("Gave the answer above.");
  return steps;
}
