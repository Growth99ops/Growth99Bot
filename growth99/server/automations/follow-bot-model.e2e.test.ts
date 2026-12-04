import { spawn, type ChildProcess } from "node:child_process";
import { closeSync, mkdirSync, openSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { expect, it } from "vitest";

import { launchVerificationServer, runControlOmb, verificationServerEnvironment } from "../../../scripts/control-omb.ts";
import { waitForExit } from "../../../server/testing/cleanup.ts";

const SPARE = "spare";
const FAKE_CLI = fileURLToPath(new URL("../../../server/testing/fake-claude-cli.ts", import.meta.url));

it("moves automations that were on the bot's old model with the bot, keeps a deliberate one, and heals a removed account on start", async () => {
  const fixture = await launchVerificationServer();
  const { dataDir, url, logPath } = fixture.info;
  let server: ChildProcess | undefined;
  const api = async (method: string, path: string, body?: unknown) => {
    const response = await fetch(url + path, {
      method, headers: { "content-type": "application/json", origin: url },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }), signal: AbortSignal.timeout(30_000),
    });
    const result = await response.json() as any;
    expect(response.ok, `${method} ${path}: ${JSON.stringify(result)}`).toBe(true);
    return result;
  };
  const restart = async (spare: boolean) => {
    await waitForExit(server ?? fixture.child, { signal: "SIGTERM" });
    const configPath = join(dataDir, "config.json");
    const config = JSON.parse(readFileSync(configPath, "utf8"));
    delete config.instances[SPARE];
    if (spare) {
      const configDir = join(dataDir, "spare-claude");
      mkdirSync(configDir, { recursive: true });
      config.instances[SPARE] = { driver: "claudeAgent", displayName: "Spare Claude", config: { cli: FAKE_CLI, configDir } };
    }
    writeFileSync(configPath, JSON.stringify(config));
    const log = openSync(logPath, "a", 0o600);
    server = spawn(process.execPath, ["--experimental-strip-types", fileURLToPath(new URL("../../../server/index.ts", import.meta.url))], {
      cwd: fileURLToPath(new URL("../../..", import.meta.url)),
      env: verificationServerEnvironment({}, dataDir, Number(new URL(url).port)), stdio: ["ignore", log, log],
    });
    closeSync(log);
    await expect.poll(async () => {
      try { return (await fetch(url + "/api/health", { signal: AbortSignal.timeout(1_000) })).ok; } catch { return false; }
    }, { timeout: 30_000 }).toBe(true);
    await api("GET", "/api/instances");
  };
  const routine = async (name: string, modelSelection: { instanceId: string; model: string }, botId: string) =>
    (await api("POST", "/api/routines", { name, prompt: "Sweep the inbox", botId, schedule: { type: "daily", time: "09:00", weekdays: [1] }, modelSelection })).routine.id as string;
  const own = async (id: string) => ((await api("GET", "/api/routines")).routines as any[]).find((each) => each.id === id)?.modelSelection;
  try {
    await restart(true);
    const { bot } = await runControlOmb(["new-bot", "--name", "Automation model fixture", "--url", url]) as any;
    const following = await routine("Inbox sweep", bot.modelSelection, bot.id);
    const deliberate = await routine("Weekly report", { instanceId: SPARE, model: "claude-opus-5" }, bot.id);
    await api("PATCH", `/api/bots/${bot.id}`, { modelSelection: { instanceId: bot.modelSelection.instanceId, model: "claude-opus-5" } });
    await expect.poll(() => own(following), { timeout: 10_000 }).toBeUndefined();
    expect(await own(deliberate)).toEqual({ instanceId: SPARE, model: "claude-opus-5" });
    await restart(false);
    await expect.poll(() => own(deliberate), { timeout: 10_000 }).toBeUndefined();
    expect(readFileSync(logPath, "utf8")).toContain(`automation "Weekly report" (${deliberate}) now follows its bot's model`);
  } finally {
    await waitForExit(server, { signal: "SIGTERM" });
    await fixture.close();
  }
}, 180_000);
