// @vitest-environment happy-dom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vitest";
import { OrganizationMembers } from "./OrganizationPeople";

const api = vi.hoisted(() => vi.fn());
vi.mock("@/state/api", () => ({ api }));

it("shows only the current roster and sends role changes with the organization ID", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  const container = document.createElement("div");
  document.body.append(container);
  const root = createRoot(container);
  const member = { email: "sam@example.test", level: "member", invited: true, departments: [], roles: [] };
  const data = { id: "studio", name: "Studio", serverAdmin: true, people: [member], departments: ["Creative"], roles: [{ id: "design", name: "Design" }] };
  api.mockResolvedValueOnce({ enabled: true }).mockResolvedValueOnce(data).mockResolvedValueOnce({
    ...data, people: [{ ...member, roles: ["design"] }],
  });
  try {
    await act(async () => root.render(<OrganizationMembers><div>other@example.test</div></OrganizationMembers>));
    expect(container.textContent).toContain("Studio members");
    expect(container.textContent).not.toContain("other@example.test");
    await act(async () => container.querySelector<HTMLButtonElement>('[aria-label="Edit sam@example.test"]')!.click());
    await act(async () => container.querySelector<HTMLInputElement>('input[type=checkbox]')!.click());
    await act(async () => { container.querySelector("form")!.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true })); });
    expect(JSON.parse(api.mock.calls[2]![1].body)).toMatchObject({ id: "studio", roles: ["design"], email: member.email });
    expect(container.textContent).toContain("Member · Design");
  } finally {
    await act(async () => root.unmount());
    container.remove();
    vi.unstubAllGlobals();
  }
});
