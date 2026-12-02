// Growth99 customization: a self-hosted server has one profile, the owner's. Everyone else who signed in with an address
// gets their own name (Settings → Your name on this server, else one made from their address) and address in the app's
// config, so the app never shows the owner's name, picture or About me as theirs. A device paired without an address is
// the owner's, as upstream treats it.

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
  admins(): readonly string[];
  nameOf(session: S): string;
}

const lower = (value: string | undefined) => value?.trim().toLowerCase() ?? "";

export function isOwner(session: ProfileSession, owner: OwnerProfile | undefined, admins: readonly string[]): boolean {
  const email = lower(session.email);
  const ownerEmail = lower(owner?.email);
  if (!email) return true;
  if (ownerEmail) return email === ownerEmail;
  return lower(admins[0]) === email;
}

export function createOwnProfile<S extends ProfileSession>(deps: OwnProfileDeps<S>) {
  return function withOwnProfile<T extends { profile?: unknown }>(config: T, session: S | null | undefined): T {
    if (!session || isOwner(session, deps.owner(), deps.admins())) return config;
    const shown = config.profile && typeof config.profile === "object" && "aboutMe" in config.profile ? { aboutMe: "" } : {};
    return { ...config, profile: { name: deps.nameOf(session), email: session.email?.trim() ?? "", ...shown } };
  };
}
