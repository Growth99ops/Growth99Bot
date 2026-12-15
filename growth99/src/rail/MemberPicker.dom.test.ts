// @vitest-environment happy-dom
import { act, createElement, useState } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vitest";
import { MemberPicker } from "./MemberPicker";

const api = vi.hoisted(() => vi.fn());
vi.mock("@/state/api", () => ({ api }));

it("searches the directory and preserves selected addresses and domain grants across filters", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  const directory = Array.from({ length: 250 }, (_, i) => "person" + i + "@example.test");
  api.mockResolvedValueOnce({ directory });
  let result: string[] = [];
  function Editor() {
    const [selected, change] = useState(["@studio.test", "other@private.test"]);
    result = selected;
    return createElement(MemberPicker, { selected, change });
  }
  try {
    await act(async () => root.render(createElement(Editor)));
    expect(host.querySelectorAll("input[type=checkbox]")).toHaveLength(50);
    const search = host.querySelector<HTMLInputElement>("input[type=search]")!;
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(search, "PERSON249");
      search.dispatchEvent(new Event("input", { bubbles: true }));
    });
    expect(host.querySelectorAll("input[type=checkbox]")).toHaveLength(1);
    const box = host.querySelector<HTMLInputElement>("input[type=checkbox]")!;
    await act(async () => box.click());
    expect(result).toEqual(["@studio.test", "other@private.test", directory[249]]);
    await act(async () => box.click());
    expect(result).toEqual(["@studio.test", "other@private.test"]);
    expect(api).toHaveBeenCalledTimes(1);
  } finally {
    await act(async () => root.unmount());
    host.remove();
    vi.unstubAllGlobals();
  }
});
