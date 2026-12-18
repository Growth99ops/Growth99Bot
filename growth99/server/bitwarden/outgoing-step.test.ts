import { afterEach, describe, expect, it } from "vitest";

import { loginMatchesHost, loginPlace } from "../../../shared/logins.ts";
import { fillLogin, type FillCandidate, type FillLoginDeps } from "../../../server/login-fill.ts";
import { FakeLoginPage, LOGIN_FORM } from "../../../server/testing/fake-login-page.ts";
import { parseTotpKey } from "../../../server/totp.ts";
import { withoutOutgoingPassword } from "./outgoing-step.ts";

const PASSWORD = "fake-S3cret!pass";
const KEY = parseTotpKey("JBSWY3DPEHPK3PXP")!;
const TOTP_FORM = `<form><input type="tel" name="totpPin" id="totpPin" aria-label="Enter code"><button>Next</button></form>`;
const DASHBOARD = { url: "https://myaccount.google.com/", html: "<title>Google Account</title><h1>Welcome</h1>" };

let page: FakeLoginPage | null = null;
afterEach(() => {
  page?.close();
  page = null;
});

/** A Google-like sign-in: the address moves to the 2-Step page at once, and the filled password box stays `swapMs`. */
function googleSignIn(swapMs: number, totp = KEY) {
  page = new FakeLoginPage("https://accounts.google.com/v3/signin/challenge/pwd", LOGIN_FORM);
  let swapAt = Number.POSITIVE_INFINITY;
  let clock = 1_700_000_010_000;
  let code = "";
  page.answer = (fields) => {
    if (fields.password) {
      page!.window.history.pushState({}, "", "/v3/signin/challenge/totp");
      swapAt = clock + swapMs;
      return null as never;
    }
    code = fields.totpPin ?? "";
    return { navigate: DASHBOARD };
  };
  const login: FillCandidate = { ...loginPlace("accounts.google.com", [], false), id: "bw", username: "analytics@example.com", source: "settings", secrets: async () => ({ password: PASSWORD, totp }) };
  const deps: FillLoginDeps = {
    engine: (args) => page!.engine(args),
    insertText: (text) => page!.insertText(text),
    press: (key) => page!.press(key),
    click: (selector) => page!.click(selector),
    remember: () => {},
    now: () => clock,
    sleep: async (ms) => {
      clock += ms;
      if (clock >= swapAt) {
        swapAt = Number.POSITIVE_INFINITY;
        page!.window.document.body.innerHTML = TOTP_FORM;
      }
    },
  };
  const fill = () => fillLogin({
    username: "analytics@example.com",
    candidates: async (host) => [login].filter((one) => loginMatchesHost(one, host)),
    available: async () => [{ site: login.site, hosts: login.hosts, exactHost: login.exactHost, username: login.username }],
  }, deps);
  return { fill, code: () => code };
}

describe("a password box the page is swapping out", () => {
  it("waits for Google's 2-Step box and types the code from the saved 2FA key", async () => {
    const { fill, code } = googleSignIn(2_000);
    const outcome = await fill();
    expect(outcome).toMatchObject({ ok: true, filled: ["username", "password", "code"] });
    expect(code()).toMatch(/^\d{6}$/u);
    expect(outcome.text).not.toContain("asked for it again");
  });

  it("waits past the five seconds a 2FA step got before", async () => {
    const { fill, code } = googleSignIn(7_000);
    const outcome = await fill();
    expect(outcome).toMatchObject({ ok: true, filled: ["username", "password", "code"] });
    expect(code()).toMatch(/^\d{6}$/u);
  });

  it("says the page asks for a code when the saved login has no 2FA key", async () => {
    const { fill } = googleSignIn(2_000, null as never);
    const outcome = await fill();
    expect(outcome.text).toContain("The page now asks for a one-time code, and the saved login has no 2FA key");
  });

  it("still reads the box it filled on the same address as the site asking again", () => {
    const same = (a: string, b: string) => a === b;
    const at = "https://example.com/login";
    expect(withoutOutgoingPassword({ href: at, password: true, passwordFilled: true }, at, same)).toMatchObject({ password: true, leaving: false });
    expect(withoutOutgoingPassword({ href: `${at}/2fa`, password: true, passwordFilled: false }, at, same)).toMatchObject({ password: true, leaving: false });
    expect(withoutOutgoingPassword({ href: `${at}/2fa`, password: true, passwordFilled: true }, null, same)).toMatchObject({ password: true, leaving: false });
    expect(withoutOutgoingPassword({ href: `${at}/2fa`, password: true, passwordFilled: true }, at, same)).toMatchObject({ password: false, leaving: true });
  });
});
