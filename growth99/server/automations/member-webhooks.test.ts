import { afterEach, describe, expect, it } from "vitest";

import { requiredScope } from "../../../server/request-auth.ts";
import { letMembersChangeWebhooks } from "./member-webhooks.ts";

const changes = [
  ["POST", "/api/webhooks"],
  ["PATCH", "/api/webhooks/hook-1"],
  ["DELETE", "/api/webhooks/hook-1"],
  ["POST", "/api/webhooks/hook-1/test"],
  ["POST", "/api/webhooks/hook-1/rotate"],
  ["GET", "/api/webhooks/hook-1/address"],
] as const;

describe("members change webhook automations", () => {
  afterEach(() => letMembersChangeWebhooks(false));

  it("keeps upstream's admin rule until the switch is on", () => {
    for (const [method, path] of changes) expect(requiredScope(method, path), `${method} ${path}`).toBe("admin");
    letMembersChangeWebhooks(true);
    for (const [method, path] of changes) expect(requiredScope(method, path), `${method} ${path}`).toBe("client");
  });

  it("opens nothing else under /api/webhooks", () => {
    letMembersChangeWebhooks(true);
    for (const [method, path] of [
      ["PUT", "/api/webhooks/hook-1"],
      ["GET", "/api/webhooks/hook-1/secret"],
      ["POST", "/api/webhooks/hook-1/address"],
      ["POST", "/api/webhooks/../config"],
      ["DELETE", "/api/webhooks"],
    ] as const) expect(requiredScope(method, path), `${method} ${path}`).toBe("admin");
  });
});
