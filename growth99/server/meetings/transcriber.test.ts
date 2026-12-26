import type { ChildProcess } from "node:child_process";
import { EventEmitter } from "node:events";
import { PassThrough } from "node:stream";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createTranscriber } from "./transcriber.ts";

function fakeWorker() {
  const jobs: Array<{ id: number; b64: string; fast: boolean }> = [];
  const child = Object.assign(new EventEmitter(), { stdin: new PassThrough(), stdout: new PassThrough(), kill: vi.fn() });
  child.stdin.setEncoding("utf8").on("data", (data: string) => { for (const line of data.split("\n").filter(Boolean)) jobs.push(JSON.parse(line)); });
  return { child: child as unknown as ChildProcess, jobs, say: (value: unknown) => child.stdout.write(`${typeof value === "string" ? value : JSON.stringify(value)}\n`), die: () => child.emit("exit", 137, null), kill: child.kill };
}
const word = (w: string) => ({ w, s: 0, e: 100 });

describe("the shared transcriber", () => {
  afterEach(() => { vi.useRealTimers(); });

  it("does the meetings' audio one piece at a time, in order, in one process", async () => {
    const worker = fakeWorker();
    const spawn = vi.fn(() => worker.child);
    const shared = createTranscriber({ spawn, log: () => {} });
    const first = shared.transcribe(Buffer.from("one")), second = shared.transcribe(Buffer.from("two"));
    await vi.waitFor(() => expect(worker.jobs).toHaveLength(1));
    worker.say("a warning from a library");
    worker.say({ id: worker.jobs[0]!.id, words: [word("one")] });
    expect(await first).toEqual([word("one")]);
    await vi.waitFor(() => expect(worker.jobs).toHaveLength(2));
    worker.say({ id: worker.jobs[1]!.id, error: "bad audio" });
    await expect(second).rejects.toThrow("bad audio");
    expect(spawn).toHaveBeenCalledTimes(1);
    shared.close();
  });

  it("starts again after a crash and does the lost piece once more, then gives up on it", async () => {
    const workers = [fakeWorker(), fakeWorker(), fakeWorker()];
    let n = 0;
    const shared = createTranscriber({ spawn: () => workers[n++]!.child, log: () => {} });
    const poison = shared.transcribe(Buffer.from("poison")), good = shared.transcribe(Buffer.from("good"));
    const refused = expect(poison).rejects.toThrow("stopped unexpectedly");
    await vi.waitFor(() => expect(workers[0]!.jobs).toHaveLength(1));
    workers[0]!.die();
    await vi.waitFor(() => expect(workers[1]!.jobs).toHaveLength(1));
    expect(workers[1]!.jobs[0]!.b64).toBe(workers[0]!.jobs[0]!.b64);
    workers[1]!.die();
    await refused;
    await vi.waitFor(() => expect(workers[2]!.jobs).toHaveLength(1));
    workers[2]!.say({ id: workers[2]!.jobs[0]!.id, words: [word("good")] });
    expect(await good).toEqual([word("good")]);
    shared.close();
  });

  it("uses the quicker model while many pieces wait, and leaves memory when idle", async () => {
    const worker = fakeWorker();
    const shared = createTranscriber({ spawn: () => worker.child, log: () => {}, quickAbove: 0, idleMs: 20 });
    const all = Promise.all(["a", "b", "c"].map((text) => shared.transcribe(Buffer.from(text))));
    for (let i = 0; i < 3; i++) {
      await vi.waitFor(() => expect(worker.jobs).toHaveLength(i + 1));
      worker.say({ id: worker.jobs[i]!.id, words: [] });
    }
    await all;
    expect(worker.jobs.map((job) => job.fast)).toEqual([false, true, false]);
    await vi.waitFor(() => expect(worker.kill).toHaveBeenCalled());
  });
});
