// Growth99 customization: what the app learns about the signed-in person at start (`/api/growth99/me`).
import { useSyncExternalStore } from "react";

let admin = false;
let ownsProfile = true;
const NONE: readonly string[] = Object.freeze([]);
let departmentAdmin: readonly string[] | null = null;
let superAdmin = false;
const watchers = new Set<() => void>();
const superWatchers = new Set<() => void>();

/** The person who runs this server (see growth99/server/people/super-admin.ts); false until the server says so. */
export function setSuperAdmin(value: boolean): void {
  if (value === superAdmin) return;
  superAdmin = value;
  if (typeof document !== "undefined") {
    if (value) document.documentElement.dataset.g99SuperAdmin = "";
    else delete document.documentElement.dataset.g99SuperAdmin;
  }
  for (const watch of superWatchers) watch();
}

export function superAdminNow(): boolean {
  return superAdmin;
}

export function useSuperAdmin(): boolean {
  return useSyncExternalStore((watch) => { superWatchers.add(watch); return () => superWatchers.delete(watch); }, () => superAdmin, () => false);
}

export function setSignedInAdmin(value: boolean): void {
  admin = value;
}

/** Whether the server's one profile (name, address, picture, About me) is this person's: the owner's, or a Team Cloud's own. */
export function setOwnsProfile(value: boolean): void {
  ownsProfile = value;
}

export function signedInOwnsProfile(): boolean {
  return ownsProfile;
}

/** Whether the signed-in person may change bots and server settings (an admin, or the owner on this machine). */
export function signedInAdmin(): boolean {
  return admin;
}

export function parseDepartmentAdmin(value: unknown): readonly string[] {
  return Array.isArray(value) ? value.filter((name): name is string => typeof name === "string") : NONE;
}

/** The departments the signed-in person is a department admin of ("" is General); empty for admins. */
export function setDepartmentAdmin(value: readonly string[]): void {
  const before = departmentAdmin;
  if (before && value.length === before.length && value.every((name, index) => name === before[index])) return;
  departmentAdmin = value.length ? value : NONE;
  for (const watch of watchers) watch();
}

/** null until the server first answers. */
export function departmentAdminNow(): readonly string[] | null {
  return departmentAdmin;
}

export function useDepartmentAdmin(): readonly string[] | null {
  return useSyncExternalStore((watch) => { watchers.add(watch); return () => watchers.delete(watch); }, () => departmentAdmin, () => null);
}

/** A department's name as people read it: General for the bots with no department. */
export const departmentLabel = (name: string): string => name || "General";
