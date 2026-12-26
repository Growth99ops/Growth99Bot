import { mkdirSync, mkdtempSync, utimesSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { createBotEngine } from "../../../server/meetings/engine.ts";
import { meetingBotName } from "../../shared/meeting-name.ts";
import { clearOldWork, freeMemoryMb, meetingIdIn, meetingPrograms, meetingScript, meetingsAtOnce, noRoom } from "./own-server.ts";

describe("meetings on this server", () => {
  it("are on only on Linux with the image's programs, and can be turned off", () => {
    const env = { G99_MEETINGS_DIR: "/opt/growth99-meetings" };
    expect(meetingPrograms(env, "linux", () => true)).toBe("/opt/growth99-meetings");
    expect(meetingPrograms(env, "linux", () => false)).toBeNull();
    expect(meetingPrograms(env, "win32", () => true)).toBeNull();
    expect(meetingPrograms({}, "linux", () => true)).toBeNull();
    expect(meetingPrograms({ ...env, G99_OWN_MEETINGS: "0" }, "linux", () => true)).toBeNull();
  });

  it("refuse a meeting there is no room for, and links from anyone's own site", () => {
    const state = { platform: "meet" as const, running: 2, atOnce: 6, freeMb: 4_000 };
    expect(noRoom(state)).toBeNull();
    expect(noRoom({ ...state, freeMb: null })).toBeNull();
    expect(noRoom({ ...state, running: 6 })).toContain("already in 6 meetings");
    expect(noRoom({ ...state, freeMb: 300 })).toContain("300 MB");
    expect(noRoom({ ...state, platform: "jitsi" })).toContain("Only Google Meet and Microsoft Teams");
  });

  it("read the limit and the free memory", () => {
    expect(meetingsAtOnce({})).toBe(6);
    expect(meetingsAtOnce({ G99_MEETINGS_AT_ONCE: "10" })).toBe(10);
    expect(meetingsAtOnce({ G99_MEETINGS_AT_ONCE: "lots" })).toBe(6);
    expect(freeMemoryMb(() => "MemTotal: 8000000 kB\nMemAvailable:    2048000 kB\n")).toBe(2_000);
    expect(freeMemoryMb(() => { throw new Error("no such file"); })).toBeNull();
  });

  it("start upstream's own command on a display of its own, with this computer's Chrome", async () => {
    let started = "";
    const ran: string[] = [];
    await createBotEngine(() => ({ text: "bot", file: "$HOME/.mausbot-meet/meetbot-x.mjs" })).join({
      chrome: "/opt/growth99-meetings/chrome",
      run: async (command) => { ran.push(command); return { ok: true, stdout: "v24.0.0", stderr: "" }; },
      start: async (command) => { started = command; return { ok: true }; },
    }, { id: "m-12345678-abcd", url: "https://meet.google.com/abc-defg-hij", platform: "meet", name: "Ada", consent: "Hi", speech: { kind: "chunks" }, maxMs: 1, lobbyMs: 1, aloneMs: 1 });
    expect(meetingIdIn(started)).toBe("m-12345678-abcd");
    const config = /printf %s (\S+) \| base64 -d/.exec(ran.find((command) => command.includes("config.json"))!)![1]!;
    expect(JSON.parse(Buffer.from(config, "base64").toString())).toMatchObject({ chrome: "/opt/growth99-meetings/chrome", stt: { kind: "chunks" } });
    const script = meetingScript(started);
    expect(script).toContain(`( ${started} )`);
    expect(script.indexOf("Xvfb -displayfd")).toBeLessThan(script.indexOf(started));
  });

  it("copy the bot whole when two meetings start at the same moment", async () => {
    const files = new Map<string, string>();
    const text = "the meeting bot ".repeat(10_000);
    const engine = createBotEngine(() => ({ text, file: "$HOME/.mausbot-meet/meetbot-x.mjs" }));
    const computer = {
      run: async (command: string) => {
        await new Promise((resolve) => setImmediate(resolve));
        if (command.startsWith("test -s")) return { ok: files.has("$HOME/.mausbot-meet/meetbot-x.mjs"), stdout: "", stderr: "" };
        const emptied = /&& : > (\S+)$/.exec(command)?.[1];
        if (emptied) files.set(emptied, "");
        const added = /^printf %s '([^']*)' >> (\S+)$/.exec(command);
        if (added) files.set(added[2]!, files.get(added[2]!)! + added[1]!);
        const unpacked = /^base64 -d (\S+) > \S+ && mv \S+ (\S+) /.exec(command);
        if (unpacked) files.set(unpacked[2]!, Buffer.from(files.get(unpacked[1]!)!, "base64").toString());
        return { ok: true, stdout: "v24.0.0", stderr: "" };
      },
      start: async () => ({ ok: true as const }),
    };
    const start = { url: "https://meet.google.com/abc-defg-hij", platform: "meet" as const, name: "Ada", consent: "Hi", speech: { kind: "chunks" as const }, maxMs: 1, lobbyMs: 1, aloneMs: 1 };
    await Promise.all(["m-11111111", "m-22222222"].map((id) => engine.join(computer, { ...start, id })));
    expect(files.get("$HOME/.mausbot-meet/meetbot-x.mjs")).toBe(text);
  });

  it("delete a meeting's working files a day after it, never the bot itself", () => {
    const home = mkdtempSync(join(tmpdir(), "g99-meetings-"));
    const root = join(home, ".mausbot-meet");
    for (const name of ["m-old00000", "m-new00000"]) {
      mkdirSync(join(root, name), { recursive: true });
      writeFileSync(join(root, name, "events.jsonl"), "{}\n");
    }
    writeFileSync(join(root, "meetbot-abc.mjs"), "");
    const twoDaysAgo = new Date(Date.now() - 2 * 86_400_000);
    utimesSync(join(root, "m-old00000", "events.jsonl"), twoDaysAgo, twoDaysAgo);
    utimesSync(join(root, "meetbot-abc.mjs"), twoDaysAgo, twoDaysAgo);
    expect(clearOldWork(home)).toEqual(["m-old00000"]);
    expect(clearOldWork(join(home, "nothing"))).toEqual([]);
  });
});

describe("the bot's name in a client's meeting", () => {
  it("is the client's, then ours, short enough to be shown whole", () => {
    expect(meetingBotName("Meeting notes", "  Smile\n Dental ")).toBe("Smile Dental - Growth99");
    expect(meetingBotName("Meeting notes", undefined)).toBe("Meeting notes");
    expect(meetingBotName("Meeting notes", " ")).toBe("Meeting notes");
    const long = meetingBotName("Meeting notes", "The Advanced Center for Aesthetic Medicine and Wellness");
    expect(long).toBe("The Advanced Center for - Growth99");
    expect(long.length).toBeLessThanOrEqual(40);
  });
});
