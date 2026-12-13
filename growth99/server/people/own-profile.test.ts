import { describe, expect, it } from "vitest";
import { createOwnProfile, isOwner, ownPersonName } from "./own-profile.ts";

const owner = { name: "Lalit Suryan", email: "lalit@growth99.com" };
const withOwnProfile = createOwnProfile({
  owner: () => owner,
  nameOf: (session: { email?: string; scopes: string[] }) => (session.email === "ted@growth99.com" ? "Ted" : "Someone"),
});
const config = { profile: { name: "Lalit Suryan", email: "lalit@growth99.com", avatarUrl: "x", aboutMe: "owner" }, other: 1 };

describe("withOwnProfile", () => {
  it("keeps the owner's profile for the owner and for the server's own machine", () => {
    expect(withOwnProfile(config, { email: "Lalit@Growth99.com", scopes: ["admin"] })).toBe(config);
    expect(withOwnProfile(config, null)).toBe(config);
  });

  it("gives another admin and a member their own name and address", () => {
    expect(withOwnProfile(config, { email: "ted@growth99.com", scopes: ["admin"] })).toEqual({ other: 1, profile: { name: "Ted", email: "ted@growth99.com", aboutMe: "" } });
    expect(withOwnProfile(config, { email: "amy@growth99.com", scopes: ["client"] }).profile).toEqual({ name: "Someone", email: "amy@growth99.com", aboutMe: "" });
  });
});

describe("ownPersonName", () => {
  const upstream = () => "Lalit Suryan";
  it("names an admin or member by their own address, never the owner, when they saved no name", () => {
    expect(ownPersonName({ email: "santosh.k@growth99.com" }, { name: "Lalit Suryan" }, upstream)).not.toBe("Lalit Suryan");
    expect(ownPersonName({ email: "amy@growth99.com" }, { name: "Lalit Suryan", email: "lalit@growth99.com" }, upstream)).not.toBe("Lalit Suryan");
  });

  it("keeps upstream's name for the owner's own address and for a session without one", () => {
    expect(ownPersonName({ email: "Lalit@growth99.com" }, { name: "Lalit Suryan", email: "lalit@growth99.com" }, upstream)).toBe("Lalit Suryan");
    expect(ownPersonName({}, { name: "Lalit Suryan" }, upstream)).toBe("Lalit Suryan");
  });
});

describe("isOwner", () => {
  it("gives every admin and member who signed in with an address their own name when the owner never saved one", () => {
    const noAddress = { name: "Lalit Suryan" };
    expect(isOwner({ email: "santosh@growth99.com" }, noAddress)).toBe(false);
    expect(isOwner({ email: "amy@growth99.com" }, noAddress)).toBe(false);
    expect(isOwner({}, noAddress)).toBe(true);
    const shown = createOwnProfile({ owner: () => noAddress, nameOf: () => "Santosh" })(config, { email: "santosh@growth99.com", scopes: ["admin"] });
    expect(shown.profile).toEqual({ name: "Santosh", email: "santosh@growth99.com", aboutMe: "" });
  });

  it("keeps the About me and photo upstream gives a member, and fills a name they never chose", () => {
    const own = { ownProfile: true as const, profile: { name: "", email: "amy@growth99.com", aboutMe: "I run ads", avatarUrl: "data:image/png;base64,AA" } };
    const shown = createOwnProfile({ owner: () => ({ name: "Lalit Suryan" }), nameOf: () => "Amy" })(own, { email: "amy@growth99.com", scopes: ["client"] });
    expect(shown.profile).toEqual({ ...own.profile, name: "Amy" });
    const named = { ...own, profile: { ...own.profile, name: "Amy Chen" } };
    expect(createOwnProfile({ owner: () => ({ name: "Lalit Suryan" }), nameOf: () => "Amy" })(named, { email: "amy@growth99.com", scopes: ["client"] })).toBe(named);
  });

  it("leaves a device paired without an address on the owner's profile, as upstream does", () => {
    expect(isOwner({}, owner)).toBe(true);
  });
});
