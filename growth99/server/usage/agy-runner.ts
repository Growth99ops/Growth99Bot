// Growth99 customization: runs Google's own `agy usage --json` for one Antigravity account, started the way upstream's
// Antigravity driver starts the CLI for that account: the same runtime, the same per-account profile and environment,
// the same bot box. The CLI reads its own sign-in from the profile; this server never reads or reuses a Google token.
import { antigravityProfileBox } from "../../../server/drivers/antigravity-profile-paths.ts";
import { prepareAntigravityProfile } from "../../../server/drivers/antigravity-acp.ts";
import { resolveAntigravityRuntime } from "../../../server/drivers/antigravity-runtime.ts";
import { nativeSignOutDone, trackNative } from "../../../server/drivers/antigravity.ts";
import { PROVIDER_CREDENTIAL_ENV, WORKSPACE_CREDENTIAL_ENV, stripControlPlaneEnv, stripCredentialEnv } from "../../../server/credential-env.ts";
import { augmentedPath } from "../../../server/env-path.ts";
import { killCliTree, spawnCli } from "../../../server/procs.ts";
import { agyUsageArgs } from "./agy-usage.ts";

export interface AgyAccount {
  id: string;
  name: string;
  /** The account's configured CLI path, as upstream's driver config has it. */
  cli?: string;
  environment: Record<string, string | undefined>;
}

export type AgyRunResult =
  | { kind: "output"; output: string }
  /** The pinned (Classic) runtime: it has no `usage` command. */
  | { kind: "classic" }
  | { kind: "timeout" }
  | { kind: "failed" };

export type AgyRun = (account: AgyAccount, timeoutMs: number) => Promise<AgyRunResult>;

const MAX_OUTPUT_BYTES = 1_000_000;

function accountEnvironment(account: AgyAccount): Record<string, string | undefined> {
  const env: Record<string, string | undefined> = { ...process.env, ...account.environment, PATH: augmentedPath() };
  stripCredentialEnv(env, [...PROVIDER_CREDENTIAL_ENV, ...WORKSPACE_CREDENTIAL_ENV]);
  stripControlPlaneEnv(env);
  return env;
}

export const runAgyUsage: AgyRun = async (account, timeoutMs) => {
  const env = accountEnvironment(account);
  const runtime = await resolveAntigravityRuntime(account.cli, env);
  if (runtime.harnessPath !== null) return { kind: "classic" };
  await nativeSignOutDone(account.id);
  const profile = await prepareAntigravityProfile({ instanceId: account.id, runtime, baseEnv: env });
  const child = spawnCli(
    runtime.executablePath,
    agyUsageArgs(profile.directory),
    { cwd: profile.directory, env: profile.environment, stdio: ["pipe", "pipe", "pipe"], box: antigravityProfileBox(profile.directory) },
    "bot",
  );
  trackNative(account.id, child);
  child.stdin.end();
  return await new Promise<AgyRunResult>((resolve) => {
    let stdout = "", stderr = "", bytes = 0, done = false;
    const finish = (result: AgyRunResult) => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      resolve(result);
    };
    const take = (chunk: string, into: "out" | "err") => {
      bytes += Buffer.byteLength(chunk);
      if (bytes > MAX_OUTPUT_BYTES) { void killCliTree(child).catch(() => false); finish({ kind: "failed" }); return; }
      if (into === "out") stdout += chunk; else stderr += chunk;
    };
    const timer = setTimeout(() => { void killCliTree(child).catch(() => false); finish({ kind: "timeout" }); }, timeoutMs);
    child.stdout.setEncoding("utf8").on("data", (chunk: string) => take(chunk, "out"));
    child.stderr.setEncoding("utf8").on("data", (chunk: string) => take(chunk, "err"));
    child.once("error", () => finish({ kind: "failed" }));
    child.once("close", () => finish({ kind: "output", output: stdout.trim() ? stdout : stderr }));
  });
};
