// chat/log-dir.mjs — where the chat's log lives, said once. pharos decides (its lib/where.mjs): CHAT_PHAROS_DIR when set, else
// PHAROS, else ~/.pharos/fold-demo (the same log foldcode's demo writes to). PHAROS_HOME names the pharos library, never the log.
// It imports only node and pharos, so chat/privacy.mjs can use it before anything else loads.
import path from "node:path";
import { pathToFileURL } from "node:url";

const here = new URL(".", import.meta.url).pathname;
const pharosHome = process.env.PHAROS_HOME ? path.resolve(process.env.PHAROS_HOME) : path.resolve(here, "..", "..", "pharos");
const { where } = await import(pathToFileURL(path.join(pharosHome, "lib", "pharos.mjs")).href);
if (typeof where !== "function") throw new Error(`the pharos at ${pharosHome} cannot say where a log lives (no where()): update that checkout`);

export const logDir = () => where("fold-demo", process.env.CHAT_PHAROS_DIR);
