// Meetings on this server itself, in place of a paid cloud computer: upstream's meeting bot runs here, each meeting with a
// private display, Chrome and sound channel, and one local Whisper transcribes them all. The Docker image has the
// programs under G99_MEETINGS_DIR (Dockerfile); without them everything here is off and upstream's rules stand.
//
// Security: the meeting's processes get a bare environment, never the server's, and only Google Meet and Microsoft
// Teams links are opened here, because Chrome's own sandbox is off where the container forbids it.
import { spawn } from "node:child_process";
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { availableParallelism } from "node:os";
import { dirname, join } from "node:path";
import { spawnBotWork } from "../../../server/oom-score.ts";
import type { MeetingComputer } from "../../../server/meetings/engine.ts";
import type { SpeechSource } from "../../../server/meetings/speech.ts";
import type { MeetingPlatform } from "../../../shared/meetings.ts";
import { createTranscriber, type Transcriber } from "./transcriber.ts";
import { WHISPER_WORKER } from "./whisper-worker.ts";

export const OWN_SERVER = "growth99-own-server";
const DEFAULT_AT_ONCE = 6;
const MIN_FREE_MB = 900;
const KEEP_WORK_MS = 24 * 60 * 60_000;
const MAX_OUTPUT = 4_000_000;

/** Where the image keeps the meeting programs, or null where meetings can't run on this machine. */
export function meetingPrograms(env: NodeJS.ProcessEnv = process.env, platform: NodeJS.Platform = process.platform, exists: (path: string) => boolean = existsSync): string | null {
  const dir = env.G99_MEETINGS_DIR?.trim();
  if (!dir || platform !== "linux" || env.G99_OWN_MEETINGS === "0") return null;
  return exists(join(dir, "venv", "bin", "python")) ? dir : null;
}

/** Whether bots can join meetings here: on this server, or on upstream's cloud computer. */
export const meetingsHere = (cloudComputer: boolean): boolean => cloudComputer || meetingPrograms() !== null;

export function meetingsAtOnce(env: NodeJS.ProcessEnv = process.env): number {
  const set = Number(env.G99_MEETINGS_AT_ONCE);
  return Number.isInteger(set) && set >= 1 && set <= 30 ? set : DEFAULT_AT_ONCE;
}

export function freeMemoryMb(read: () => string = () => readFileSync("/proc/meminfo", "utf8")): number | null {
  try {
    const kb = /^MemAvailable:\s+(\d+) kB/m.exec(read())?.[1];
    return kb ? Math.floor(Number(kb) / 1024) : null;
  } catch {
    return null;
  }
}

/** Why this server can't take one more meeting now, or null when it can. */
export function noRoom(state: { platform: MeetingPlatform; running: number; atOnce: number; freeMb: number | null }): string | null {
  if (state.platform === "jitsi") return "Only Google Meet and Microsoft Teams meetings can be joined from this server.";
  if (state.running >= state.atOnce) return `This server is already in ${state.running} meetings, its limit. An admin can raise G99_MEETINGS_AT_ONCE.`;
  if (state.freeMb !== null && state.freeMb < MIN_FREE_MB) return `This server has only ${state.freeMb} MB of memory free, too little for one more meeting.`;
  return null;
}

/** The meeting's own display and the shared sound server around upstream's start command; its Chrome profile goes with it. */
export function meetingScript(command: string): string {
  return [
    "set -u",
    'work="$(mktemp -d)"',
    'pulseaudio --check 2>/dev/null || pulseaudio --daemonize=yes --exit-idle-time=-1 --disallow-exit=yes -n -L "module-native-protocol-unix" -L "module-null-sink sink_name=growth99_idle" 2>/dev/null || true',
    'Xvfb -displayfd 1 -screen 0 1280x800x24 -nolisten tcp > "$work/display" 2>/dev/null &',
    "screen=$!",
    'for _ in $(seq 100); do [ -s "$work/display" ] && break; sleep 0.1; done',
    'export DISPLAY=":$(cat "$work/display")"',
    `( ${command} )`,
    'kill "$screen" 2>/dev/null',
    'rm -rf "$work"',
    'rm -rf "$HOME"/.mausbot-meet/"$MEETING"/profile "$HOME"/.mausbot-meet/"$MEETING"/media',
  ].join("\n");
}

/** Chrome for a meeting. Most Docker hosts refuse the namespaces its sandbox needs; only there it runs without one. */
export function chromeScript(chrome: string): string {
  return [
    "#!/bin/sh",
    "if unshare --user --map-root-user --pid --fork true 2>/dev/null; then sandbox=; else sandbox=--no-sandbox; fi",
    `exec '${chrome.replace(/'/g, "'\\''")}' $sandbox --disable-dev-shm-usage --disk-cache-size=52428800 "$@"`,
    "",
  ].join("\n");
}

/** The meeting's folder name in upstream's start command. */
export const meetingIdIn = (command: string): string => /\/(m-[a-z0-9-]{8,62})\b/.exec(command)?.[1] ?? "none";

/** Meeting folders hold the audio sent for transcription: they go a day after their last write. */
export function clearOldWork(home: string, now = Date.now()): string[] {
  const root = join(home, ".mausbot-meet");
  if (!existsSync(root)) return [];
  const gone: string[] = [];
  for (const name of readdirSync(root)) {
    const path = join(root, name);
    if (!name.startsWith("m-")) continue;
    const events = join(path, "events.jsonl");
    if (now - statSync(existsSync(events) ? events : path).mtimeMs < KEEP_WORK_MS) continue;
    rmSync(path, { recursive: true, force: true });
    gone.push(name);
  }
  return gone;
}

function createOwnServer(programs: string, dataDir: string, log: (line: string) => void) {
  const home = join(dataDir, "growth99", "meetings-work");
  const temp = join(home, "tmp");
  mkdirSync(temp, { recursive: true, mode: 0o700 });
  writeFileSync(join(home, "whisper_worker.py"), WHISPER_WORKER);
  const chrome = join(home, "chrome");
  writeFileSync(chrome, chromeScript(process.env.AGENT_BROWSER_EXECUTABLE_PATH || "/usr/bin/google-chrome"), { mode: 0o755 });
  const env = {
    HOME: home, TMPDIR: temp, LANG: "C.UTF-8", PULSE_RUNTIME_PATH: join(home, "pulse"),
    PATH: [dirname(process.execPath), "/usr/local/bin", "/usr/bin", "/bin"].join(":"),
  };
  const running = new Set<number>();
  let transcriber: Transcriber | null = null;

  const computer: MeetingComputer = {
    chrome,
    run: (command, timeoutMs) => new Promise((resolve) => {
      const child = spawnBotWork(() => spawn("bash", ["-c", command], { env, cwd: home, stdio: ["ignore", "pipe", "pipe"], windowsHide: true }));
      let stdout = "", stderr = "";
      const timer = setTimeout(() => { stderr += " The command took too long."; child.kill("SIGKILL"); }, timeoutMs);
      child.stdout.setEncoding("utf8").on("data", (data: string) => { if (stdout.length < MAX_OUTPUT) stdout += data; });
      child.stderr.setEncoding("utf8").on("data", (data: string) => { if (stderr.length < 10_000) stderr += data; });
      child.on("error", (error) => { clearTimeout(timer); resolve({ ok: false, stdout, stderr: error.message }); });
      child.on("close", (code) => { clearTimeout(timer); resolve({ ok: code === 0, stdout, stderr }); });
    }),
    start: (command) => new Promise((resolve) => {
      const child = spawnBotWork(() => spawn("bash", ["-c", meetingScript(command)],
        { env: { ...env, MEETING: meetingIdIn(command) }, cwd: home, detached: true, stdio: "ignore", windowsHide: true }));
      child.on("error", (error) => resolve({ ok: false, error: error.message }));
      child.on("spawn", () => {
        const pid = child.pid!;
        running.add(pid);
        child.on("exit", () => running.delete(pid));
        child.unref();
        resolve({ ok: true });
      });
    }),
  };

  function tidy(): void {
    try {
      clearOldWork(home);
    } catch (error) {
      log(`[growth99] old meeting files were not cleared: ${String(error)}`);
    }
  }
  tidy();
  setInterval(tidy, 60 * 60_000).unref();

  return {
    computer,
    speech(): SpeechSource {
      transcriber ??= createTranscriber({
        log,
        spawn: () => spawnBotWork(() => spawn("nice", ["-n", "5", join(programs, "venv", "bin", "python"), join(home, "whisper_worker.py"),
          join(programs, "models"), "small.en", "base.en", String(Math.max(1, availableParallelism() - 1))],
        { env, cwd: home, stdio: ["pipe", "pipe", "ignore"], windowsHide: true })),
      });
      const shared = transcriber;
      return { kind: "chunks", provider: "own", transcribe: (audio) => shared.transcribe(audio) };
    },
    room: (platform: MeetingPlatform) => noRoom({ platform, running: running.size, atOnce: meetingsAtOnce(), freeMb: freeMemoryMb() }),
  };
}

/** Upstream's meeting host asks these first; each answers null where meetings don't run on this server. */
export function ownServerMeetings(dataDir: string, log: (line: string) => void) {
  const programs = meetingPrograms();
  const own = programs ? createOwnServer(programs, dataDir, log) : null;
  return {
    here: own !== null,
    speech: (): SpeechSource | null => own?.speech() ?? null,
    computerFor(record: { platform: MeetingPlatform }): { boxId: string } | { error: string } | null {
      if (!own) return null;
      const full = own.room(record.platform);
      return full ? { error: full } : { boxId: OWN_SERVER };
    },
    computer: (boxId: string): MeetingComputer | null => (boxId === OWN_SERVER ? own?.computer ?? null : null),
  };
}
