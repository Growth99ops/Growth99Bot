import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/relay-server", () => ({ serverFetch: vi.fn() }));

import { serverFetch } from "@/lib/relay-server";
import { refreshAppInfo } from "./view-only";
import { departmentAdminNow, parseDepartmentAdmin } from "./me";
import { hiddenGroupChats, parseHiddenGroupChats, setHiddenGroupChats } from "./sidebar/hidden-group-chats";

const answer = (body: unknown, ok = true) => vi.mocked(serverFetch).mockResolvedValueOnce({ ok, json: async () => body } as Response);

describe("refreshAppInfo", () => {
  afterEach(() => { vi.mocked(serverFetch).mockReset(); setHiddenGroupChats(undefined); });

  it("applies the server's group chat setting", async () => {
    answer({ hiddenGroupChats: { all: true, departments: [] } });
    expect(await refreshAppInfo()).toBe(true);
    expect(hiddenGroupChats()).toEqual({ all: true, departments: [] });
  });

  it("remembers which departments the person administers, and forgets them when the server says none", async () => {
    expect(parseDepartmentAdmin(["DevOps", 3, ""])).toEqual(["DevOps", ""]);
    answer({ departmentAdmin: ["DevOps"] });
    await refreshAppInfo();
    expect(departmentAdminNow()).toEqual(["DevOps"]);
    answer({});
    await refreshAppInfo();
    expect(departmentAdminNow()).toEqual([]);
  });

  it("keeps the setting it has when the server does not answer, or refuses", async () => {
    setHiddenGroupChats(parseHiddenGroupChats({ all: true, departments: [] }));
    vi.mocked(serverFetch).mockRejectedValueOnce(new Error("aborted"));
    expect(await refreshAppInfo()).toBe(false);
    answer({}, false);
    expect(await refreshAppInfo()).toBe(false);
    expect(hiddenGroupChats()).toEqual({ all: true, departments: [] });
  });
});
