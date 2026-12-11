// native/chat/remote-model.mjs — THE ONE MODEL THAT IS NOT ON THIS COMPUTER, named in one place, with nothing heavy imported (models.mjs, thread.mjs and talk.mjs all need to know it).
// The owner, 2026-12-11: "add the ability to chat with models from opencode, limit to the cheapest deepseek". LIMIT is the point: this file names the only remote model there is, and
// `isRemote` is true for that exact name and no other, so a message can never name some other model on OpenCode's computers (models.mjs lists only this one, and only while it is switched on).
//
// WHY THIS ONE (measured 2026-12-11 through the person's own opencode login, one harmless prompt each: "Reply with exactly one word: ready"):
//   opencode-go/deepseek-v4.1-flash      answered "ready" in 2.4 s. A flat subscription the person already has: no per-token spend, and the flash tier, not pro.
//   opencode/deepseek-v4.1-flash         answered "ready" in 1.6 s. Pay per token: $0.12 in and $0.48 out per million (models.dev catalogue, read 2026-12-11).
//   opencode/deepseek-v4.1-flash-free    refused: "Free usage limit reached" (HTTP 429, retry after ~16.8 h). A free tier is also the one that may keep what it is sent.
//   opencode/deepseek-v4-pro and opencode-go/deepseek-v4-pro: the pro tier, more than ten times the flash price per token; not the cheapest.
// So the cheapest DeepSeek that answers is the flash one under the person's own subscription. If the person later wants another, it is this one line.
export const REMOTE = Object.freeze({
  name: "opencode-go/deepseek-v4.1-flash", provider: "opencode-go", id: "deepseek-v4.1-flash", label: "DeepSeek V4.1 Flash (OpenCode Go)",
  // the context window the catalogue declares for it (1,000,000 tokens, models.dev read 2026-12-11): what Gary's fits-the-window rule is told
  window: 1_000_000,
});

/** true only for the one remote model */
export const isRemote = (name) => String(name ?? "") === REMOTE.name;

/** where the model that is words a reply runs, said the way the chat says it about itself. A reply must never say "on this computer" of a model that is not. */
export function modelIs(name) {
  if (isRemote(name)) return {
    remote: true,
    a: `A language model on OpenCode's computers (${REMOTE.label}; what I hand it leaves this computer)`,
    the: `${REMOTE.label}, a model on OpenCode's computers (what I hand it leaves this computer)`,
    plain: "a model on OpenCode's computers",
  };
  return { remote: false, a: `A small language model on this computer (${name})`, the: `the small model on this computer (${name})`, plain: "the small model on this computer" };
}
