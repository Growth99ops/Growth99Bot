// Growth99 customization: Settings → People as Version 6 draws it: Copy invite link beside the title, an "Invite someone"
// card, then "Members" as a table (person, role, devices, last seen, spend, actions). It reads and saves the same things
// upstream's People section does (the sign-in lists in the config, signed-in sessions, this month's spend per person),
// with upstream's own helpers. Where upstream's section shows something else (people managed by a portal), upstream's
// section stays and this one is not drawn.
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import type { ReactNode } from "react";
import { ArrowUp, Check, ChevronDown, Loader2, MoreHorizontal, RefreshCw, Upload } from "lucide-react";

import { CopyLink, inviteLink, lastSeenLabel, mergePeople, type Person, type Role } from "@/components/PeopleSection";
import { canPairDevices } from "@/components/ServerPairingCard";
import { Select } from "@/components/Select";
import { normalizeAccessEntry, withEntry, withoutEntry, type SignInLists } from "@/components/SignInAccessCard";
import { useYou } from "@/components/settings/account-summary";
import { useSettingsShell } from "@/components/settings/settings-shell";
import { copyText } from "@/lib/copy-text";
import { t } from "@/lib/i18n";
import { LICENCE_CHANGED } from "@/lib/licence-state";
import { readMembership } from "@/lib/membership";
import { serverFetch } from "@/lib/relay-server";
import { readSharedSessionState } from "@/lib/shared-session";
import { formatUsd, hasFiniteCost } from "@/lib/usage";
import { api } from "@/state/store";
import { RowMenu } from "../../ui/RowMenu";
import { OrganizationMembers } from "../../OrganizationPeople";
import { SettingsGroup } from "@/components/SettingsPrimitives";

const IDENTITY = ["blue", "purple", "cyan", "pink", "coral", "yellow", "teal"] as const;

export function personLabel(person: Pick<Person, "entry" | "isDomain">): string {
  return person.isDomain ? `Everyone at ${person.entry.slice(1)}` : person.entry;
}

export function identityOf(entry: string): (typeof IDENTITY)[number] {
  let hash = 0;
  for (const char of entry) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  return IDENTITY[hash % IDENTITY.length]!;
}

export function devicesLabel(count: number): string {
  return count === 0 ? "—" : count === 1 ? "1 device" : `${count} devices`;
}

export function shortLastSeen(lastSeenAt: number | null, now = Date.now()): string {
  if (lastSeenAt === null || now - lastSeenAt < 24 * 60 * 60_000) return lastSeenLabel(lastSeenAt, now);
  return new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric" }).format(new Date(lastSeenAt));
}

export function membersSummary(people: readonly Person[]): string {
  const admins = people.filter((person) => person.role === "admin").length;
  return `${people.length} ${people.length === 1 ? "person" : "people"}, ${admins} ${admins === 1 ? "admin" : "admins"}`;
}

interface Loaded { lists: SignInLists; people: Person[]; base: string; emailOffered: boolean | null }

function usePeople(enabled: boolean) {
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [portal, setPortal] = useState(false);
  const latest = useRef(0);
  const load = useCallback(async () => {
    const request = ++latest.current;
    setLoading(true);
    setError(null);
    try {
      const activity = Promise.all([
        api("/api/auth/sessions").catch(() => ({ sessions: [] })),
        api("/api/usage?groupBy=user").catch(() => ({ groups: [] })),
      ]);
      const [config, domain, environment] = await Promise.all([
        api("/api/config"),
        api("/api/settings/custom-domain").catch(() => null),
        serverFetch("/.well-known/openmausbot/environment").then((res) => (res.ok ? res.json() : null)).catch(() => null),
      ]);
      if (request !== latest.current) return;
      const lists: SignInLists = {
        admins: Array.isArray(config?.signIn?.admins) ? config.signIn.admins : [],
        members: Array.isArray(config?.signIn?.members) ? config.signIn.members : [],
      };
      const managed = readMembership(config).authority === "portal";
      setPortal(managed);
      if (managed) return;
      const roster = {
        lists,
        base: typeof domain?.publicUrl === "string" && domain.publicUrl ? domain.publicUrl : window.location.origin,
        emailOffered: environment?.capabilities?.emailSignIn === true ? true : environment ? false : null,
      };
      setLoaded(previous => previous ?? { ...roster, people: mergePeople(lists, [], []) });
      const [sessions, usage] = await activity;
      if (request !== latest.current) return;
      const signedIn = Array.isArray(sessions?.sessions) ? sessions.sessions : [];
      const spent = Array.isArray(usage?.groups) ? usage.groups : [];
      setLoaded({ ...roster, people: mergePeople(lists, signedIn, spent) });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      if (request === latest.current) setLoading(false);
    }
  }, []);
  useEffect(() => { if (enabled) void load(); }, [enabled, load]);
  return { loaded, loading, error, setError, portal, load };
}

export function PeopleSettings({ children }: { children: ReactNode }) {
  const { ctx } = useSettingsShell();
  const fallback = <SettingsGroup label={t("settings.people.members")} block="members">{children}</SettingsGroup>;
  const cards = <PeopleCards>{fallback}</PeopleCards>;
  return ctx.team ? cards : <OrganizationMembers fallback={cards}>{children}</OrganizationMembers>;
}

function PeopleCards({ children }: { children: ReactNode }) {
  const [allowed, setAllowed] = useState<boolean>();
  useEffect(() => {
    let alive = true;
    void readSharedSessionState().then(state => {
      if (alive) setAllowed(canPairDevices(state));
    }).catch(() => { if (alive) setAllowed(false); });
    return () => { alive = false; };
  }, []);
  const people = usePeople(allowed === true);
  if (allowed === false || people.portal || (!people.loaded && people.error)) return children;
  if (!people.loaded) return <section data-g99-people="loading" role="status">Loading members…</section>;
  return <Cards data={people.loaded} loading={people.loading} error={people.error} setError={people.setError} reload={people.load} />;
}

function Cards({ data, loading, error, setError, reload }: {
  data: Loaded;
  loading: boolean;
  error: string | null;
  setError(error: string | null): void;
  reload(): Promise<void>;
}) {
  const { setHeaderAction } = useSettingsShell();
  const { profile, session } = useYou();
  const me = (profile?.email ?? (session?.kind === "session" ? session.email : undefined) ?? "").trim().toLowerCase();
  const [draft, setDraft] = useState("");
  const [role, setRole] = useState<Role>("member");
  const [link, setLink] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);

  const general = inviteLink(data.base, "@");
  useLayoutEffect(() => {
    if (!setHeaderAction) return;
    setHeaderAction(
      <button type="button" className="ui-button" data-g99-copy-invite="" onClick={() => {
        void copyText(general).then((result) => { if (result === "copied") { setCopied(true); window.setTimeout(() => setCopied(false), 1600); } else setLink(general); });
      }}>{copied ? <Check size={16} aria-hidden="true" /> : <Upload size={16} aria-hidden="true" />}{copied ? "Copied" : "Copy invite link"}</button>,
    );
    return () => setHeaderAction(null);
  }, [setHeaderAction, general, copied]);

  const save = async (next: SignInLists): Promise<boolean> => {
    setBusy(true);
    setError(null);
    try {
      await api("/api/config", { method: "PUT", body: JSON.stringify({ signIn: next }) });
      window.dispatchEvent(new Event(LICENCE_CHANGED));
      await reload();
      return true;
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
      return false;
    } finally {
      setBusy(false);
    }
  };

  const invite = async () => {
    if (busy) return;
    const entry = normalizeAccessEntry(draft);
    if (!entry) { setError("Type an email address, or @company.com for everyone there."); return; }
    if (!(await save(withEntry(data.lists, entry, role)))) return;
    setDraft("");
    setLink(inviteLink(data.base, entry));
  };

  const people = useMemo(() => [...data.people].sort((a, b) => Number(b.entry === me) - Number(a.entry === me)), [data.people, me]);

  return <>
    <section data-g99-people="invite" aria-labelledby="g99-invite-title">
      <div data-g99-card-head="">
        <h3 id="g99-invite-title">Invite someone</h3>
      </div>
      {data.emailOffered === false && <p data-g99-note="warning">{t("people.notHosted")}</p>}
      <form data-g99-invite="" onSubmit={(event) => { event.preventDefault(); void invite(); }}>
        <input value={draft} onChange={(event) => setDraft(event.target.value)} disabled={busy}
          placeholder="name@company.com, or @company.com for everyone there" aria-label="Email or domain to invite" />
        <Select value={role} onChange={(event) => setRole(event.target.value as Role)} aria-label="Role" disabled={busy}>
          <option value="member">User</option>
          <option value="admin">Admin</option>
        </Select>
        <button type="submit" disabled={busy || !draft.trim()} className="ui-button ui-button-primary">
          {busy ? <Loader2 size={16} className="animate-spin" aria-hidden="true" /> : <ArrowUp size={16} aria-hidden="true" />}Send invite
        </button>
      </form>
      <p data-g99-hint="">Admins change settings, AI providers and keys. Users chat with bots and answer approvals.</p>
      {link && <CopyLink link={link} />}
      {error && <p role="alert" data-g99-note="danger">{error}</p>}
    </section>

    <section data-g99-people="members" aria-labelledby="g99-members-title">
      <div data-g99-card-head="">
        <h3 id="g99-members-title">Members</h3>
        <span data-g99-card-meta="">{membersSummary(people)}</span>
        <button type="button" className="settings-quiet" aria-label="Refresh" title="Refresh" disabled={loading || busy} onClick={() => void reload()}>
          <RefreshCw size={15} aria-hidden="true" className={loading ? "animate-spin" : undefined} />
        </button>
      </div>
      {people.length === 0 ? <p data-g99-hint="">No one yet. Invite someone above.</p> : (
        <div role="table" aria-label="Members" data-g99-members="">
          <div role="row" data-g99-members-head="">
            <span role="columnheader">Person</span>
            <span role="columnheader">Role</span>
            <span role="columnheader">Devices</span>
            <span role="columnheader">Last seen</span>
            <span role="columnheader" data-g99-num="">Spend</span>
            <span role="columnheader"><span className="sr-only">Actions</span></span>
          </div>
          {people.map((person) => (
            <MemberRow key={person.entry} person={person} you={person.entry === me} yourName={profile?.name?.trim() ?? ""} busy={busy} pending={loading}
              onRole={(next) => void save(withEntry(data.lists, person.entry, next))}
              onRemove={() => void save(withoutEntry(data.lists, person.entry))}
              onLink={() => setLink(inviteLink(data.base, person.entry))} />
          ))}
        </div>
      )}
    </section>
  </>;
}

function MemberRow({ person, you, yourName, busy, pending, onRole, onRemove, onLink }: {
  person: Person;
  you: boolean;
  yourName: string;
  busy: boolean;
  pending: boolean;
  onRole(role: Role): void;
  onRemove(): void;
  onLink(): void;
}) {
  const shown = personLabel(person);
  const name = you && yourName ? yourName : shown;
  const spend = hasFiniteCost(person.costUsd) ? `${person.estimated ? "~" : ""}${formatUsd(person.costUsd)}` : "—";
  return (
    <div role="row" data-g99-member={person.role} data-g99-identity={you ? "accent" : identityOf(person.entry)}>
      <span role="cell" data-g99-person="" title={person.entry}>
        <span aria-hidden="true" data-g99-initial="">{(person.isDomain ? person.entry.slice(1) : name).charAt(0).toUpperCase()}</span>
        <span data-g99-person-text="">
          <span data-g99-person-name="">{name}{you && <span data-g99-you=""><span aria-hidden="true" />You</span>}</span>
          {name !== shown && <span data-g99-person-line="">{shown}</span>}
        </span>
      </span>
      <span role="cell">
        <RowMenu label={`Role of ${person.entry}`} disabled={busy} className="ui-button"
          trigger={<>{person.role === "admin" ? "Admin" : "User"}<ChevronDown size={14} aria-hidden="true" /></>}
          items={[
            { label: "Admin", checked: person.role === "admin", onSelect: () => { if (person.role !== "admin") onRole("admin"); } },
            { label: "User", checked: person.role === "member", onSelect: () => { if (person.role !== "member") onRole("member"); } },
          ]} />
      </span>
      <span role="cell" data-g99-quiet="">{pending || person.isDomain ? "—" : devicesLabel(person.devices)}</span>
      <span role="cell" data-g99-quiet="" data-g99-num="">{pending || person.isDomain ? "—" : shortLastSeen(person.lastSeenAt)}</span>
      <span role="cell" data-g99-spend="" data-g99-num="" title={`${person.turns} turns this month`}>{pending ? "-" : spend}</span>
      <span role="cell">
        <RowMenu label={`Actions for ${person.isDomain ? shown : person.entry}`} disabled={busy} className="settings-quiet"
          trigger={<MoreHorizontal size={19} aria-hidden="true" />}
          items={[
            { label: "Invite link", onSelect: onLink },
            { label: "Remove", danger: true, onSelect: onRemove },
          ]} />
      </span>
    </div>
  );
}

