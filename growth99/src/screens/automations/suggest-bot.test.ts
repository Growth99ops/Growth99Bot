import { describe, expect, it } from "vitest";

import { suggestBot } from "./suggest-bot";

const bots = [
  { id: "git", name: "G99 Git Alerts", description: "Watches GitHub Actions" },
  { id: "dns", name: "Infra DNS Bot", description: "Keeps DNS records healthy", connectorScopes: { apps: { "zoho-desk": "read" } } },
  { id: "aws", name: "AWS Cost invoices", description: "Reads AWS invoices and cost reports" },
];

describe("suggested bot", () => {
  it("suggests the bot that already works with the app the request names", () => {
    expect(suggestBot("Every weekday at 9 AM, check the Zoho Desk queue for DNS tickets", bots)).toEqual({ botId: "dns", reason: "Suggested, because it already works with Zoho Desk" });
  });

  it("falls back to the bot whose job shares the request's words", () => {
    expect(suggestBot("On the 1st of the month, summarise the AWS invoices", bots)).toEqual({ botId: "aws", reason: "Suggested, because its job matches what you asked" });
  });

  it("suggests nobody on a vague request", () => {
    expect(suggestBot("Every morning, summarise my inbox", bots)).toBeNull();
    expect(suggestBot("", bots)).toBeNull();
  });
});
