// chat/test-env.mjs — the chat's tests run as the chat runs (this machine's settings), with no model, so a run can be compared, and with a log of their
// own: never the person's real one. Loaded by `npm test` (node --import).
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

// each test process gets its own log: the runner hands its children its environment, and a shared log would carry one file's corrections into the next
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "fold-test-"));
if (!process.env.CHAT_PHAROS_DIR || process.env.CHAT_PHAROS_DIR === process.env.FOLD_TEST_LOG) {
  Object.assign(process.env, { CHAT_PHAROS_DIR: path.join(dir, "chat"), PHAROS: path.join(dir, "gate"), PHAROS_CHATTER: path.join(dir, "chatter"), FOLD_TEST_LOG: path.join(dir, "chat") });
}
for (const [k, v] of Object.entries({ FOLD_MOUTH: "", FOLD_SECOND_EYE: "" })) process.env[k] ??= v;
await import("./settings.mjs");
