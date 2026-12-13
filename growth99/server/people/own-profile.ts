// Growth99 customization: a self-hosted server has one profile, the owner's. Everyone else who signed in with an address
// gets their own name (Settings → Your name on this server, else one made from their address) and address in the app's
// config, so the app never shows the owner's name, picture or About me as theirs. A device paired without an address is
// the owner's, as upstream treats it; someone who signed in with an address is the owner only when the profile holds
// that address.
import { nameFromEmail } from "../../../shared/bot-owner.ts";

export interface OwnerProfile {
  name?: string;
  email?: string;
}

export interface ProfileSession {
  email?: string;
  token?: unknown;
  scopes: readonly string[];
}

export interface OwnProfileDeps<S extends ProfileSession> {
  owner(): OwnerProfile | undefined;
  nameOf(session: S): string;
}

const lower = (value: string | undefined) => value?.trim().toLowerCase() ?? "";

export function isOwner(session: Pick<ProfileSession, "email">, owner: OwnerProfile | undefined): boolean {
  const email = lower(session.email);
  return !email || email === lower(owner?.email);
}

export function createOwnProfile<S extends ProfileSession>(deps: OwnProfileDeps<S>) {
  return function withOwnProfile<T extends { profile?: unknown }>(config: T, session: S | null | undefined): T {
    if (!session || isOwner(session, deps.owner())) return config;
    if ("ownProfile" in config && config.ownProfile === true) return withName(config, deps.nameOf(session));
    const shown = config.profile && typeof config.profile === "object" && "aboutMe" in config.profile ? { aboutMe: "" } : {};
    return { ...config, profile: { name: deps.nameOf(session), email: session.email?.trim() ?? "", ...shown } };
  };
}

function withName<T extends { profile?: unknown }>(config: T, name: string): T {
  const profile = config.profile && typeof config.profile === "object" ? config.profile as { name?: string } : {};
  return profile.name?.trim() ? config : { ...config, profile: { ...profile, name } };
}

/** The name a self-hosted session goes by when its person saved none. Upstream takes the only admin for the owner and
 * gives them the profile's name; here an address other than the profile's always gets a name made from itself. */
export function ownPersonName<S extends { email?: string }>(session: S, profile: OwnerProfile | undefined, upstream: (session: S) => string): string {
  const email = lower(session.email);
  return email && email !== lower(profile?.email) ? nameFromEmail(email) : upstream(session);
}
