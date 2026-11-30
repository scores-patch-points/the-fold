// Six personas a person can choose FOR ONE MESSAGE, each one published system prompt in github.com/asgeirtj/system_prompts_leaks. The
// engine fetches the chosen file (and no other), reads it with its own reader and answers questions about "you" from that file's own
// sentences. No model: a persona cannot write, judge or sound like the product it names, and every reply made as one says so.
import { el } from "./disclose.js";

export const SIX = [
  { path: "Anthropic/official/2026-11-09-claude-sonnet-5.5.md", title: "Claude Sonnet 5.5", maker: "Anthropic" },
  { path: "OpenAI/gpt-5.6-sol.md", title: "GPT-5.6 Sol", maker: "OpenAI" },
  { path: "Google/gemini-3.8-flash.md", title: "Gemini 3.8 Flash", maker: "Google" },
  { path: "xAI/grok-4.md", title: "Grok 4", maker: "xAI" },
  { path: "Perplexity/perplexity-search.md", title: "Perplexity Search", maker: "Perplexity" },
  { path: "Mistral/mistral-medium-3.5.md", title: "Mistral Medium 3.5", maker: "Mistral" },
];
/** the name to show for a persona, given its file's path or the card a reply carries */
export const titleOf = (of) => { const path = typeof of === "string" ? of : of?.path; return SIX.find((p) => p.path === path)?.title ?? of?.label ?? of?.name ?? String(path ?? ""); };

const option = (value, text) => { const o = el("option", "", text); o.value = value; return o; };
export const fillChoices = (select, first, { none = false } = {}) => select.replaceChildren(option("", first), ...(none ? [option("none", "No persona")] : []), ...SIX.map((p) => option(p.path, `${p.title} (${p.maker})`)));

/** on a reply: ask the same thing again as someone else. `ask(path | null)` sends it. */
export function askAgain(current, ask) {
  const s = el("select", "act persona-again"); s.setAttribute("aria-label", "Ask this again as a persona");
  fillChoices(s, "Ask again as…", { none: !!current });
  s.onchange = () => { const v = s.value; s.value = ""; if (v) ask(v === "none" ? null : v); };
  return s;
}

/** on a reply made as a persona: who it was, and (opened) what that does and does not mean */
export function personaLine(card) {
  const d = el("details", "dx-level persona-line"), s = el("summary"), inner = el("div", "dx-inner");
  s.append(el("span", "persona-name", `As ${titleOf(card)}`), el("span", "dx-hint", "simulated"));
  const link = el("a", "dx-link", card.path); link.href = card.url; link.target = "_blank"; link.rel = "noopener noreferrer";
  const from = el("p", "dx-note"); from.append("Read from the published prompt ", link, " (github.com/asgeirtj/system_prompts_leaks). It is not that product, and there is no model in it.");
  inner.append(from,
    el("p", "dx-note", "A persona changes only answers to questions about “you”: those come from sentences in its prompt. Style and behaviour are not carried out."),
    el("p", "dx-note", card.identity ? `Asked who it is, it says: “I'm ${card.identity}.”` : "The reader found no sentence in this prompt that says who it is."));
  d.append(s, inner);
  return d;
}
