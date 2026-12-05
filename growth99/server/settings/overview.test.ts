import { describe, expect, it } from "vitest";

import { PASS, type RouteContext } from "../../../server/routes/pass.ts";
import { createSettingsOverviewRoutes, SETTINGS_OVERVIEW_PATH } from "./overview.ts";

function call(path: string, method = "GET") {
  const sent: Array<{ status: number; body: unknown }> = [];
  const ctx = {
    path,
    method,
    res: {},
    json: (_res: unknown, status: number, body: unknown) => { sent.push({ status, body }); },
  } as unknown as RouteContext;
  return { ctx, sent };
}

describe("settings overview route", () => {
  const route = createSettingsOverviewRoutes({ now: () => 1_000_000, uptimeS: () => 250 });

  it("says when the server process started", async () => {
    const { ctx, sent } = call(SETTINGS_OVERVIEW_PATH);
    await route(ctx);
    expect(sent).toEqual([{ status: 200, body: { startedAt: 750_000 } }]);
  });

  it("answers only GET on its own path", async () => {
    expect(await route(call("/api/other").ctx)).toBe(PASS);
    const { ctx, sent } = call(SETTINGS_OVERVIEW_PATH, "POST");
    await route(ctx);
    expect(sent[0]?.status).toBe(405);
  });
});
