// @vitest-environment happy-dom
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { initialState, StoreContext } from "@/state/store";
import { growth99HoldsNewBot } from "./new-bot";
import { NewBotHost } from "./NewBotDialog";

let container: HTMLDivElement, root: Root;
let fetch: ReturnType<typeof vi.fn>;
const dispatch = vi.fn();

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  fetch = vi.fn(async () => new Response("{}", { status: 200, headers: { "content-type": "application/json" } }));
  vi.stubGlobal("fetch", fetch);
  container = document.createElement("div"); document.body.append(container); root = createRoot(container);
});
afterEach(async () => { await act(async () => root.unmount()); container.remove(); vi.unstubAllGlobals(); dispatch.mockReset(); });

const button = (name: string) => [...document.querySelectorAll("button")].find((one) => one.textContent?.trim() === name || one.getAttribute("aria-label") === name);

async function mount() {
  const value = { state: { ...initialState, sections: ["Devops", "Support"] }, dispatch, flushBotPatches: async () => null, refreshInstances: async () => {}, refreshModels: async () => {} };
  await act(async () => root.render(createElement(StoreContext.Provider, { value }, createElement(NewBotHost))));
}

it("asks first, and Cancel makes no bot at all", async () => {
  await mount();
  let held = false;
  await act(async () => { held = growth99HoldsNewBot({ type: "newBot" }); });
  expect(held).toBe(true);
  expect(document.querySelector('[role="dialog"]')?.textContent).toContain("What should this bot do?");
  const purpose = document.querySelector("textarea")!;
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!.set!.call(purpose, "Answer Zoho support tickets");
    purpose.dispatchEvent(new Event("input", { bubbles: true }));
  });
  expect((document.querySelector('input:not([type])') as HTMLInputElement | null)?.value ?? document.querySelectorAll("input")[0]?.value).toBe("Zoho Support Tickets Bot");
  await act(async () => button("Cancel")!.click());
  expect(document.querySelector('[role="dialog"]')).toBeNull();
  expect(fetch).not.toHaveBeenCalled();
  expect(dispatch).not.toHaveBeenCalled();
});

it("keeps Create bot off until the job is described", async () => {
  await mount();
  await act(async () => { growth99HoldsNewBot({ type: "newBot", section: "Support" }); });
  expect((button("Create bot") as HTMLButtonElement).disabled).toBe(true);
  expect((document.querySelector("select") as HTMLSelectElement | null)?.value).toBe("Support");
  await act(async () => button("Close without making a bot")!.click());
  expect(fetch).not.toHaveBeenCalled();
});
