import { afterEach, describe, expect, it, vi } from "vitest";

const calls: string[] = [];
let answer: () => Promise<unknown> = async () => ({ n: calls.length });
vi.mock("@/state/api", () => ({ api: (path: string) => { calls.push(path); return answer(); } }));

const { forgetShared, peekShared, readShared } = await import("./shared-read");

afterEach(() => {
  forgetShared();
  calls.length = 0;
  answer = async () => ({ n: calls.length });
});

describe("readShared", () => {
  it("shares a read in flight among every caller", async () => {
    const [a, b] = await Promise.all([readShared("/x"), readShared("/x")]);
    expect(calls).toEqual(["/x"]);
    expect(a).toBe(b);
  });

  it("serves a fresh answer without asking, and asks again when it is older than allowed", async () => {
    await readShared("/x");
    await readShared("/x", { maxAgeMs: 60_000 });
    expect(calls).toHaveLength(1);
    await readShared("/x", { maxAgeMs: 0 });
    expect(calls).toHaveLength(2);
  });

  it("keeps the last answer when a read fails, and keeps a refresh's answer under the plain path", async () => {
    await readShared("/x");
    answer = async () => { throw new Error("down"); };
    await expect(readShared("/x")).rejects.toThrow("down");
    expect(peekShared("/x")).toEqual({ n: 1 });
    answer = async () => ({ fresh: true });
    await readShared("/x", { force: true, url: "/x?refresh=1" });
    expect(calls.at(-1)).toBe("/x?refresh=1");
    expect(peekShared("/x")).toEqual({ fresh: true });
  });

  it("keeps a bounded number of answers", async () => {
    for (let index = 0; index < 50; index++) await readShared(`/p${index}`);
    expect(peekShared("/p0")).toBeNull();
    expect(peekShared("/p49")).not.toBeNull();
  });
});
