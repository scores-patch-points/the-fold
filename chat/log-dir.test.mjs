import test from "node:test";
import assert from "node:assert/strict";
import os from "node:os";
import path from "node:path";
import { logDir } from "./log-dir.mjs";

test("the chat asks pharos where its log is: CHAT_PHAROS_DIR, else PHAROS, else ~/.pharos/fold-demo; PHAROS_HOME never moves it", () => {
  const was = { CHAT_PHAROS_DIR: process.env.CHAT_PHAROS_DIR, PHAROS: process.env.PHAROS, PHAROS_HOME: process.env.PHAROS_HOME };
  try {
    Object.assign(process.env, { CHAT_PHAROS_DIR: "/tmp/chat", PHAROS: "/tmp/all", PHAROS_HOME: "/tmp/library" });
    assert.equal(logDir(), path.resolve("/tmp/chat"));
    delete process.env.CHAT_PHAROS_DIR;
    assert.equal(logDir(), path.resolve("/tmp/all"));
    delete process.env.PHAROS;
    assert.equal(logDir(), path.join(os.homedir(), ".pharos", "fold-demo"));
  } finally {
    for (const [k, v] of Object.entries(was)) { if (v === undefined) delete process.env[k]; else process.env[k] = v; }
  }
});
