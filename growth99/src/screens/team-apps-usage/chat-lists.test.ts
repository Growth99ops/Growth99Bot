import { describe, expect, it } from "vitest";

import type { RoutineRun } from "@/lib/routines";
import type { Task } from "@/state/store";
import { conversationRows, runRows } from "./chat-lists";

const task = (threadId: string, title: string, extra: Partial<Task> = {}): Task => ({ threadId, title, createdAt: 1, ...extra });

describe("conversationRows", () => {
  const tasks = [
    task("a", "**TED scan** #25", { updatedAt: 30 }),
    task("b", "Check the Vault", { updatedAt: 50 }),
    task("c", "Old work", { updatedAt: 10, archivedAt: 11 }),
    task("d", "Nightly sync", { updatedAt: 60, routineRunId: "r1" }),
  ];

  it("lists open conversations newest first, without automation runs or markup", () => {
    expect(conversationRows(tasks, "", false).map((row) => [row.threadId, row.title])).toEqual([["b", "Check the Vault"], ["a", "TED scan #25"]]);
  });

  it("filters by every word typed", () => {
    expect(conversationRows(tasks, "ted 25", false).map((row) => row.threadId)).toEqual(["a"]);
    expect(conversationRows(tasks, "vault ted", false)).toEqual([]);
  });

  it("shows archived conversations only behind the filter", () => {
    expect(conversationRows(tasks, "", true).map((row) => row.threadId)).toEqual(["c"]);
  });
});

describe("runRows", () => {
  const run = (id: string, extra: Partial<RoutineRun>): RoutineRun => ({
    id, routineId: "r", routineName: "Zoho tickets", target: "bot", botId: "dns", runOn: "bot" as RoutineRun["runOn"], scheduledFor: 1, createdAt: 1, status: "completed", manual: false, ...extra,
  });

  it("keeps one bot's runs, newest first, with a plain failure reason", () => {
    const rows = runRows([
      run("1", { startedAt: 10 }),
      run("2", { startedAt: 20, status: "failed", error: "Unknown model gpt-9\nstack" }),
      run("3", { botId: "other" }),
    ], "dns");
    expect(rows.map((row) => [row.id, row.result, row.reason])).toEqual([["2", "failed", "Unknown model gpt-9"], ["1", "done", undefined]]);
  });

  it("leaves out skips nobody was told about", () => {
    expect(runRows([run("1", { status: "missed", skipped: { count: 2 } as RoutineRun["skipped"] })], "dns")).toEqual([]);
  });
});
