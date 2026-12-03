import { beforeEach, describe, expect, it, vi } from "vitest";

const answers: Array<unknown> = [];
vi.mock("@/state/api", () => ({ api: vi.fn(async () => { const next = answers.shift(); if (next instanceof Error) throw next; return next; }) }));

const { currentNeedsYou, refreshNeedsYou, settleNeedsYouItem } = await import("./use-needs-you");

const report = (ids: Array<[string, "answer" | "fix" | "approval"]>) => ({
  total: ids.length,
  items: ids.map(([id, kind]) => ({ id, kind, title: id })),
  parts: { answers: ids.filter(([, kind]) => kind === "answer").length, fixes: ids.filter(([, kind]) => kind === "fix").length, approvals: ids.filter(([, kind]) => kind === "approval").length },
});

describe("the one Needs you source in the app", () => {
  beforeEach(() => { answers.length = 0; });

  it("shows the server's list, then keeps it when a read fails", async () => {
    expect(currentNeedsYou().loading).toBe(true);
    answers.push(report([["answer:a", "answer"], ["fix:r1", "fix"]]));
    await refreshNeedsYou();
    expect(currentNeedsYou()).toMatchObject({ total: 2, loading: false, parts: { answers: 1, fixes: 1, approvals: 0 } });
    answers.push(new Error("offline"));
    await refreshNeedsYou();
    expect(currentNeedsYou().total).toBe(2);
  });

  it("drops an answered item from every count at once, and keeps it out until the server agrees", async () => {
    answers.push(report([["answer:a", "answer"], ["fix:r1", "fix"]]));
    await refreshNeedsYou();
    settleNeedsYouItem("answer:a");
    expect(currentNeedsYou()).toMatchObject({ total: 1, parts: { answers: 0, fixes: 1 } });
    answers.push(report([["answer:a", "answer"], ["fix:r1", "fix"]]));
    await refreshNeedsYou();
    expect(currentNeedsYou().total).toBe(1);
    answers.push(report([["fix:r1", "fix"]]));
    await refreshNeedsYou();
    answers.push(report([["answer:a", "answer"], ["fix:r1", "fix"]]));
    await refreshNeedsYou();
    expect(currentNeedsYou().total, "a new ask with the same id counts again once the old one is gone").toBe(2);
  });
});
