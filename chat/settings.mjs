// chat/settings.mjs — HOW THE CHAT BEHAVES IS SAID HERE, ONCE, for every program that starts it (the owner, 2026-12-08: "they should be identical and
// draw from the same files"). Each launcher used to choose its own switches, so the same files answered differently in two places. A launcher now sets only
// what is its own: the port, where the log goes, the privacy setting, and whether the voice must be asked for.
//   Order of say: the launcher's environment, then <the folder holding the-fold>/chat-settings.json (this machine's paths; never committed), then below.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const HOME_OF_CHAT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");   // the folder holding the-fold and its siblings

// THE BEHAVIOUR: the same everywhere. A launcher turns one off by setting it empty.
export const BEHAVIOUR = Object.freeze({ FOLD_PHRASES: "1", FOLD_VARIANTS: "1", FOLD_GROUND: "1", FOLD_NAMES: "1", FOLD_TEXTBOOKS: "1", FOLD_SECOND_EYE: "1", FOLD_MOUTH: "gemma2:2b" });
// WHERE THE SIBLINGS ARE: taken only when the file or folder is there, so a missing one stays a gap that names itself
const beside = (...p) => path.join(HOME_OF_CHAT, ...p);
const FOUND = () => ({ PANINI_HOME: beside("Panini"), PENELOPE_HOME: beside("penelope"), JANUS_HOME: beside("janus"), PHAROS_HOME: beside("pharos"), PHAROS_REPO: beside("pharos"),
  FOLD_FEATCTX_DIR: beside("Panini", "tables"), FOLD_SUPPORT_AUX: beside("Panini", "tables", "support-aux.json"), FOLD_MOOD_MARKING: beside("Panini", "tables", "mood-marking.json"),
  MATHJS_DIR: beside("khora", "node_modules", "mathjs"), WORDNET_ZIP: path.join(os.homedir(), "nltk_data", "corpora", "wordnet.zip"),
  // the places the language priors are installed by convention; a machine that keeps them elsewhere says so in chat-settings.json
  KHORA_PRIORS_DIR: path.join(os.homedir(), "nexus", "priors-data", "janus"), ENG_PRIORS: path.join(os.homedir(), ".fold", "ud-codecs", "eng-gum") });

/** applySettings(env) → { file, set: [names this call filled], gap } : fills only what is not already said */
export function applySettings(env = process.env) {
  const file = env.FOLD_SETTINGS || beside("chat-settings.json"), set = [];
  let own = {}, gap = null;
  if (fs.existsSync(file)) { try { own = JSON.parse(fs.readFileSync(file, "utf8")).env ?? {}; } catch (e) { gap = `${file} is not readable JSON: ${String(e?.message ?? e).slice(0, 100)}`; } }
  const fill = (k, v) => { if (env[k] === undefined && v !== undefined && v !== null) { env[k] = String(v); set.push(k); } };
  for (const [k, v] of Object.entries(own)) fill(k, v);
  for (const [k, v] of Object.entries(BEHAVIOUR)) fill(k, v);
  for (const [k, v] of Object.entries(FOUND())) if (fs.existsSync(v)) fill(k, v);
  return { file: fs.existsSync(file) ? file : null, set, gap };
}

export const applied = applySettings();
if (applied.gap) console.error("chat settings:", applied.gap);
