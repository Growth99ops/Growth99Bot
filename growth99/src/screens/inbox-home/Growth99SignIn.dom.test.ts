// @vitest-environment happy-dom
import { createElement } from "react";
import { flushSync } from "react-dom";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { Growth99SignIn, type SignInPage } from "./Growth99SignIn";

let host: HTMLElement;
let root: Root;
beforeEach(() => {
  host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
});
afterEach(() => {
  flushSync(() => root.unmount());
  host.remove();
});

function show(change: Partial<SignInPage>) {
  const page: SignInPage = {
    environment: null, connected: false, pairsAgain: false, joined: null, opening: false, initialCode: "ABCD-EFGH-JK23", reason: null, mode: "code",
    sent: false, busy: false, error: null, email: "", otp: "", code: "ABCD-EFGH-JK23", label: "", problem: null, hint: null,
    setEmail: vi.fn(), setOtp: vi.fn(), setSent: vi.fn(), setCode: vi.fn(), setLabel: vi.fn(), newAttempt: vi.fn(),
    submitEmail: vi.fn((event) => event.preventDefault()), submitCode: vi.fn((event) => event.preventDefault()), switchMode: vi.fn(), ...change,
  };
  flushSync(() => root.render(createElement(Growth99SignIn, { page })));
  return page;
}

it("offers a signed-in browser only the app", () => {
  show({ connected: true });
  expect(host.textContent).toContain("already connected");
  expect(host.querySelector("form")).toBeNull();
});

it("lets a signed-in browser use a link made on the person's own server", () => {
  const page = show({ connected: true, pairsAgain: true });
  expect(host.textContent).toContain("already connected");
  expect(host.querySelector<HTMLInputElement>("#pair-code")?.value).toBe("ABCD-EFGH-JK23");
  host.querySelector<HTMLButtonElement>("button[type=submit]")!.click();
  expect(page.submitCode).toHaveBeenCalledOnce();
});

it("says where it signed in, with a link that goes there at once", () => {
  show({ connected: true, pairsAgain: true, joined: { to: "/?thread=t-1", name: "studio-box" } });
  expect(host.querySelector("[data-pair-joined]")?.textContent).toContain("studio-box");
  expect(host.querySelector("[data-pair-joined] a")?.getAttribute("href")).toBe("/?thread=t-1");
  expect(host.querySelector("form")).toBeNull();
});
