import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import type { BotVisibility } from "../../../../shared/wire.ts";
import { policyFile } from "../../../server/department-access/file.ts";
import { DepartmentAccess, type AccessBot, type DepartmentAccessStore } from "../../../server/department-access/service.ts";
import { peopleRows, planAdd, planCell, planRemove, type ApiCall, type CanDo, type PeopleAccess, type SignInLists } from "./people-model";

const OWNER = "lalit@growth99.test";
const MEMBERS = ["arjun", "priya", "kiran", "neha", "rohan", "sneha"].map((name) => `${name}@growth99.test`);
const LISTS: SignInLists = { admins: [OWNER], members: MEMBERS };

/** The owner's setup on 3 Dec: Devops with one department admin, Infra with five people, CRO with nobody, members seeing
 * only their departments, no roles. */
const DEC3 = {
  version: 1,
  roles: [],
  departments: { Devops: [], Infra: [] },
  managed: {},
  people: { Infra: ["kiran@growth99.test", "neha@growth99.test", "rohan@growth99.test", "sneha@growth99.test"] },
  admins: { Devops: ["arjun@growth99.test"], Infra: ["priya@growth99.test"] },
  defaultAccess: "nobody",
};

const BOTS: AccessBot[] = [
  { id: "ssh", name: "SSH Audit Bot", section: "Devops" },
  { id: "image", name: "DevOPS Image Update", section: "Devops" },
  { id: "git", name: "G99 Git Alerts", section: "Devops" },
  { id: "waf", name: "WAF-AWS", section: "Infra" },
  { id: "dns", name: "Infra DNS Bot", section: "Infra" },
  { id: "cro", name: "CRO CHIEF", section: "CRO" },
  { id: "site", name: "Site Review" },
];

class FakeStore implements DepartmentAccessStore {
  bots: AccessBot[];
  sections = ["Devops", "Infra", "CRO"];
  constructor(bots: AccessBot[]) { this.bots = bots; }
  patchBot(id: string, patch: { visibility: BotVisibility }) {
    const bot = this.bots.find((one) => one.id === id);
    if (bot) Object.assign(bot, patch);
    return bot ?? null;
  }
  onChange() { return () => {}; }
}

let dir: string;
let access: DepartmentAccess;
let lists: SignInLists;

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "g99-people-"));
  mkdirSync(join(dir, "growth99"), { recursive: true });
  writeFileSync(policyFile(dir), JSON.stringify(DEC3));
  access = new DepartmentAccess({ dataDir: dir, store: new FakeStore(BOTS.map((bot) => ({ ...bot }))), audienceMoved: () => {} });
  access.start();
  lists = { admins: [...LISTS.admins], members: [...LISTS.members] };
});
afterEach(() => { access.close(); rmSync(dir, { recursive: true, force: true }); });

const answer = (): PeopleAccess => ({ ...access.state(), people: lists, owner: OWNER });

/** Sends the planned calls the way the routes do: department and viewer writes go to the service, sign-in to the lists. */
function send(calls: ApiCall[]): void {
  for (const call of calls) {
    if (call.path.endsWith("/departments")) expect(access.setDepartment(call.body).ok).toBe(true);
    else if (call.path.endsWith("/viewers")) expect(access.setViewer(call.body).ok).toBe(true);
    else lists = call.body.signIn as SignInLists;
  }
}

const table = () => peopleRows(answer(), lists).map((row) => [row.entry, row.kind, row.cells.map((cell) => `${cell.department}:${cell.canDo}`).join(" ")]);

describe("People table", () => {
  it("shows the 3 Dec setup: owner first and locked, each person in their own departments", () => {
    expect(table()).toEqual([
      [OWNER, "owner", ""],
      ["arjun@growth99.test", "member", "Devops:manage"],
      ["kiran@growth99.test", "member", "Infra:use"],
      ["neha@growth99.test", "member", "Infra:use"],
      ["priya@growth99.test", "member", "Infra:manage"],
      ["rohan@growth99.test", "member", "Infra:use"],
      ["sneha@growth99.test", "member", "Infra:use"],
    ]);
    const rows = peopleRows(answer(), lists);
    expect(rows.every((row) => row.invited)).toBe(true);
    expect(rows.flatMap((row) => row.open)).toEqual([]);
  });

  it("choosing what every cell already says sends nothing, and the stored policy is untouched", () => {
    const before = readFileSync(policyFile(dir), "utf8");
    for (const row of peopleRows(answer(), lists)) {
      for (const cell of row.cells) {
        const plan = planCell(answer(), row.entry, cell.department, cell.canDo);
        expect(plan).toEqual({ calls: [], confirm: null });
      }
    }
    expect(readFileSync(policyFile(dir), "utf8")).toBe(before);
  });

  it("an edit and its undo give back exactly the stored policy", () => {
    const before = readFileSync(policyFile(dir), "utf8");
    const steps: Array<[string, string, CanDo, CanDo]> = [
      ["kiran@growth99.test", "Infra", "use", "manage"],
      ["priya@growth99.test", "Infra", "manage", "use"],
      ["arjun@growth99.test", "Devops", "manage", "none"],
      ["neha@growth99.test", "Infra", "use", "view"],
    ];
    for (const [who, department, was, to] of steps) {
      const there = planCell(answer(), who, department, to);
      if ("error" in there) throw new Error(there.error);
      send(there.calls);
      expect(peopleRows(answer(), lists).find((row) => row.entry === who)?.cells.find((cell) => cell.department === department)?.canDo ?? "none").toBe(to);
      const back = planCell(answer(), who, department, was);
      if ("error" in back) throw new Error(back.error);
      send(back.calls);
      const stored = JSON.parse(readFileSync(policyFile(dir), "utf8"));
      const original = JSON.parse(before);
      for (const list of [stored.people, stored.admins, original.people, original.admins]) for (const name of Object.keys(list)) list[name].sort();
      expect({ ...stored, viewers: undefined }).toEqual({ ...original, viewers: undefined });
      expect(Object.keys(stored.viewers ?? {})).toEqual([]);
    }
    expect(lists).toEqual(LISTS);
  });

  it("adding a person to CRO restricts nothing else and needs no confirmation (members see only their departments)", () => {
    const plan = planAdd(answer(), lists, { email: "Mira@Growth99.test", canDo: "use", departments: ["CRO"] });
    if ("error" in plan) throw new Error(plan.error);
    expect(plan.confirm).toBeNull();
    expect(plan.calls).toEqual([
      { method: "PUT", path: "/api/config", body: { signIn: { admins: [OWNER], members: [...MEMBERS, "mira@growth99.test"] } } },
      { method: "PUT", path: "/api/growth99/department-access/departments", body: { department: "CRO", roles: [], people: ["mira@growth99.test"], admins: [] } },
    ]);
  });

  it("asks before restricting a department that is open to everyone", () => {
    access.setDefaultAccess({ defaultAccess: "everyone" });
    expect(peopleRows(answer(), lists).find((row) => row.entry === "kiran@growth99.test")?.open).toEqual(["", "CRO"]);
    const plan = planCell(answer(), "kiran@growth99.test", "CRO", "use");
    if ("error" in plan) throw new Error(plan.error);
    expect(plan.confirm).toMatch(/CRO is open to everyone now/);
  });

  it("removing someone takes them off the sign-in list and out of their departments only", () => {
    const plan = planRemove(answer(), lists, "priya@growth99.test");
    expect(plan.confirm).toMatch(/Remove priya@growth99.test\?/);
    send(plan.calls);
    expect(lists.members).not.toContain("priya@growth99.test");
    expect(table().find(([entry]) => entry === "priya@growth99.test")).toBeUndefined();
    expect(table().find(([entry]) => entry === "kiran@growth99.test")).toEqual(["kiran@growth99.test", "member", "Infra:use"]);
  });

  it("a department admin session never sends roles or view-only changes", () => {
    const plan = planCell({ ...answer(), departmentAdmin: true }, "kiran@growth99.test", "Infra", "manage");
    if ("error" in plan) throw new Error(plan.error);
    expect(plan.calls[0]!.body).not.toHaveProperty("roles");
    expect(planCell({ ...answer(), departmentAdmin: true }, "kiran@growth99.test", "Infra", "view")).toEqual({ error: "Only an admin can make someone view-only." });
  });
});
