// native/chat/net-gate-child.mjs — preloaded into every Node process the chat starts (NODE_OPTIONS --import): the same door, with the setting it was started under.
import { install } from "./net-gate.mjs";
install({ setting: () => JSON.parse(process.env.FOLD_NET) });
