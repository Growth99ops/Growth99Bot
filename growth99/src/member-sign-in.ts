// Growth99 customization: the Antigravity sign-in panel for members. Their read-only copy of an account has no install
// descriptor, and upstream's AntigravitySignIn keeps the Google sign-in (with its box for the pasted code) only for an
// instance that has one; it never shows the install step, so the descriptor's contents are never read.
import type { InstanceInfo } from "@/state/store";

const GOOGLE_SIGN_IN_ONLY: NonNullable<InstanceInfo["install"]> = { managed: { label: "", downloadBytes: 0, sizeUnknown: true } };

export function signInInstance(instance: InstanceInfo): InstanceInfo {
  if (!instance.readOnly || instance.driverKind !== "antigravityAgent" || instance.install) return instance;
  return { ...instance, install: GOOGLE_SIGN_IN_ONLY };
}
