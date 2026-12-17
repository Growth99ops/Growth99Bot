import { describe, expect, it } from "vitest";

import { askFor, loginSubtitle, loginTitle, loginsNamed, namedLoginPrompt, spokenName, withSpokenName } from "./login-names.ts";

const login = (username: string, name?: string) => ({ site: "google.com", username, ...(name === undefined ? {} : { name }) });

describe("login names", () => {
  it("says a name only when it adds to the site and username", () => {
    expect(spokenName(login("ana@example.test", "Search Console"))).toBe("Search Console");
    expect(spokenName(login("ana@example.test", "ANA@example.test"))).toBeUndefined();
    expect(spokenName(login("ana@example.test", "google.com"))).toBeUndefined();
    expect(spokenName(login("ana@example.test", "accounts.google.com"))).toBeUndefined();
    expect(spokenName(login("ana@example.test"))).toBeUndefined();
    expect(withSpokenName("google.com (ana@example.test)", login("ana@example.test", "Search\nConsole"))).toBe('"Search Console": google.com (ana@example.test)');
  });

  it("finds a login by username, then name, then the part before the @", () => {
    const all = [login("seo@example.test", "Search Console"), login("ads@example.test", "seo"), login("ops@example.test")];
    expect(loginsNamed(all, "SEO@example.test")).toEqual([all[0]]);
    expect(loginsNamed(all, '"search  console"')).toEqual([all[0]]);
    expect(loginsNamed(all, "seo")).toEqual([all[1]]);
    expect(loginsNamed(all, "ops")).toEqual([all[2]]);
    expect(loginsNamed(all, "example")).toEqual([]);
    expect(loginsNamed([login("", undefined)], " ")).toEqual([]);
  });

  it("returns every login the words fit, never a guess", () => {
    const all = [login("seo@example.test", "One"), login("seo@other.test", "Two")];
    expect(loginsNamed(all, "seo")).toEqual(all);
  });

  it("words how to ask for one", () => {
    expect(askFor(login("a@x.test"))).toBe("a@x.test");
    expect(askFor(login("a@x.test", "Ads"))).toBe('a@x.test (named "Ads")');
    expect(askFor(login("", "Ads"))).toBe('"Ads"');
    expect(askFor(login(""))).toBe("");
  });

  it("tells a bot with logins to ask for one by name, listed or not", () => {
    expect(namedLoginPrompt([login("a@x.test", "Ads")])).toContain("If it is not in this list, still open the site's login page");
    expect(namedLoginPrompt([])).toBe("");
  });

  it("titles a Vault row by name and puts the rest below", () => {
    expect([loginTitle(login("a@x.test", "Ads")), loginSubtitle(login("a@x.test", "Ads"))]).toEqual(["Ads", "a@x.test · google.com"]);
    expect([loginTitle(login("a@x.test", "a@x.test")), loginSubtitle(login("a@x.test", "a@x.test"))]).toEqual(["a@x.test", "google.com"]);
    expect([loginTitle(login("a@x.test")), loginSubtitle(login("a@x.test"))]).toEqual(["google.com", "a@x.test"]);
  });
});
