// @vitest-environment happy-dom
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const api = vi.hoisted(() => vi.fn());
vi.mock("@/state/api", () => ({ api }));

import { BitwardenItemBots } from "./BitwardenAccess";

let host: HTMLDivElement;
let root: Root;
const bots = [{ id: "ads", name: "Ads Bot" }, { id: "seo", name: "SEO Bot" }];
const label = (text: string) => [...host.querySelectorAll("label")].find((one) => one.textContent?.includes(text))!;
const button = (text: string) => [...host.querySelectorAll("button")].find((one) => one.textContent === text)!;

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  api.mockReset();
  host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
});
afterEach(async () => {
  await act(async () => root.unmount());
  host.remove();
  vi.unstubAllGlobals();
});

describe("who can use a Bitwarden item", () => {
  it("saves only the chosen bots, and says when none is", async () => {
    const onSaved = vi.fn(async () => {});
    await act(async () => root.render(createElement(BitwardenItemBots, { id: "bitwarden:i1:google.com", name: "Search Console", value: "all", bots, onCancel: () => {}, onSaved })));
    await act(async () => label("Only these bots").querySelector("input")!.click());
    expect(host.textContent).toContain("No bot can use Search Console until you choose one.");
    await act(async () => label("SEO Bot").querySelector("input")!.click());
    api.mockResolvedValueOnce({});
    await act(async () => button("Save").click());
    expect(api).toHaveBeenCalledWith("/api/growth99/bitwarden/access", { method: "PUT", body: JSON.stringify({ id: "bitwarden:i1:google.com", bots: ["seo"] }) });
    expect(onSaved).toHaveBeenCalledOnce();
  });

  it("keeps the picker open with the server's reason when saving fails", async () => {
    const onSaved = vi.fn(async () => {});
    await act(async () => root.render(createElement(BitwardenItemBots, { id: "bitwarden:i1", name: "Note", value: ["ads"], bots, onCancel: () => {}, onSaved })));
    api.mockRejectedValueOnce(new Error("Choose every bot, or bots that exist."));
    await act(async () => button("Save").click());
    expect(host.querySelector('[role="alert"]')!.textContent).toBe("Choose every bot, or bots that exist.");
    expect(onSaved).not.toHaveBeenCalled();
    expect(button("Save").disabled).toBe(false);
  });
});
