import { expect, it } from "vitest";

import { safePreview } from "./safe-preview";

it.each([
  "Temporary Password: example",
  "https://chat.googleapis.com/v1/spaces/example/messages?key=example&token=example",
  'Payload {"api_key":"example"}',
  "Authorization: Bearer example",
  "Details " + "x".repeat(180) + " secret=example",
])("hides sensitive previews including offscreen content", (input) => {
  expect(safePreview(input)).toBe("Sensitive preview hidden");
});

it("keeps ordinary updates short and readable", () => {
  expect(safePreview("  Password reset\n completed ")).toBe("Password reset completed");
  expect(safePreview("a".repeat(200))).toBe("a".repeat(119) + "…");
});
