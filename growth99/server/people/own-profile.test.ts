import { describe, expect, it } from "vitest";
import { createOwnProfile, isOwner } from "./own-profile.ts";

const owner = { name: "Lalit Suryan", email: "lalit@growth99.com" };
const withOwnProfile = createOwnProfile({
  owner: () => owner,
  admins: () => ["lalit@growth99.com", "ted@growth99.com"],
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

describe("isOwner", () => {
  it("falls back to the first admin when the owner never saved an address", () => {
    expect(isOwner({ email: "ted@growth99.com", scopes: ["admin"] }, { name: "T" }, ["ted@growth99.com"])).toBe(true);
    expect(isOwner({ email: "amy@growth99.com", scopes: ["client"] }, { name: "T" }, ["ted@growth99.com"])).toBe(false);
  });

  it("treats a paired device without an address as the owner's only when it is a full-access device on a one-admin server", () => {
    expect(isOwner({ scopes: ["admin"] }, owner, ["lalit@growth99.com"])).toBe(true);
    expect(isOwner({ scopes: ["admin"], token: "script" }, owner, ["lalit@growth99.com"])).toBe(false);
    expect(isOwner({ scopes: ["client"] }, owner, ["lalit@growth99.com"])).toBe(false);
  });
});
