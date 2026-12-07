import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createSignInMail, type MailMessage } from "../../../server/sign-in-mail.ts";

describe("sign-in code email", () => {
  const flags = globalThis as { __growth99UpstreamNames?: boolean };
  let before: readonly [boolean | undefined, string | undefined];
  beforeEach(() => {
    before = [flags.__growth99UpstreamNames, process.env.GROWTH99_UPSTREAM_NAMES];
    flags.__growth99UpstreamNames = false;
    delete process.env.GROWTH99_UPSTREAM_NAMES;
  });
  afterEach(() => {
    flags.__growth99UpstreamNames = before[0];
    if (before[1] !== undefined) process.env.GROWTH99_UPSTREAM_NAMES = before[1];
  });

  it("names Growth99 Bot, not MausBot", async () => {
    const sent: MailMessage[] = [];
    const mail = createSignInMail({ url: "smtps://signin%40example.com:pw@smtp.example.com:465", transport: { sendMail: async (m) => sent.push(m) } });
    await mail.send("a@example.com", "bots.example.com");
    await mail.send("b@example.com");
    expect(sent[0]?.subject).toBe("Your Growth99 Bot sign-in code for bots.example.com");
    expect(sent[1]?.subject).toBe("Your Growth99 Bot sign-in code");
    expect(sent[1]?.text).toContain("sign in to Growth99 Bot is");
    expect(sent.map((m) => m.subject + m.text).join("")).not.toContain("MausBot");
    expect(sent[0]?.from).toBe("signin@example.com");
  });
});
