// Growth99 customization: Settings → Vault as the design lays out each saved item: who may use it and when it was last
// used in columns of their own, between the name and the actions. Upstream's rows, forms and actions stay as they are;
// these columns are drawn into each row from the same list the page loads.
import { useEffect, useLayoutEffect, useState } from "react";
import { createPortal } from "react-dom";

import type { LoginBots, LoginSummary } from "../../../../shared/logins";
import type { LinkedSecret, VaultSecret } from "../../../../shared/vault";
import { BotAvatar } from "@/components/Avatar";
import { activeLocale, t } from "@/lib/i18n";
import { relativeTime } from "@/lib/memory";
import { listVault } from "@/lib/vault";
import { useBotsApartFromTurns } from "@/state/apart-from-turns";

type Item = { kind: "login"; login: LoginSummary } | { kind: "secret"; secret: VaultSecret | LinkedSecret };
type Row = { element: HTMLElement; item: Item };

const ROWS = "[data-vault] li[data-login-row], [data-vault] li[data-secret-row]";

function rowsFor(list: HTMLElement[], logins: LoginSummary[], secrets: Array<VaultSecret | LinkedSecret>): Row[] {
  const used = new Set<object>();
  return list.flatMap((element): Row[] => {
    const site = element.getAttribute("data-login-row");
    const name = element.getAttribute("data-secret-row");
    const login = site !== null ? logins.find((one) => one.site === site && !used.has(one)) : undefined;
    const secret = name !== null ? secrets.find((one) => one.name === name && !used.has(one)) : undefined;
    if (login) { used.add(login); return [{ element, item: { kind: "login", login } }]; }
    if (secret) { used.add(secret); return [{ element, item: { kind: "secret", secret } }]; }
    return [];
  });
}

export function VaultMore() {
  const [section, setSection] = useState<HTMLElement | null>(null);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const root = document.querySelector<HTMLElement>('[data-look="settings"]');
    if (!root) return;
    const scan = () => setSection(root.querySelector<HTMLElement>('[data-vault] > [data-settings-block="vault-more"]'));
    scan();
    const observer = new MutationObserver(scan);
    observer.observe(root, { childList: true, subtree: true });
    return () => observer.disconnect();
  }, []);
  const [host, setHost] = useState<HTMLElement | null>(null);
  useLayoutEffect(() => {
    if (!section) return;
    const element = document.createElement("div");
    element.setAttribute("data-g99-vault-more", "");
    section.before(element);
    setHost(element);
    return () => { element.remove(); section.removeAttribute("data-g99-open"); setHost(null); };
  }, [section]);
  useEffect(() => { section?.toggleAttribute("data-g99-open", open); }, [section, open]);
  if (!host || !section) return null;
  const title = section.querySelector("h3")?.textContent ?? "";
  return createPortal(
    <button type="button" aria-expanded={open} onClick={() => setOpen((now) => !now)}>
      {open ? `Hide password managers and keys` : `${title}: password managers and keys`}
      <svg aria-hidden="true" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M6 9l6 6 6-6" /></svg>
    </button>, host);
}

export function VaultColumns() {
  const [elements, setElements] = useState<HTMLElement[]>([]);
  const [items, setItems] = useState<{ logins: LoginSummary[]; secrets: Array<VaultSecret | LinkedSecret> } | null>(null);
  useEffect(() => {
    const root = document.querySelector<HTMLElement>('[data-look="settings"]');
    if (!root) return;
    let shown = "";
    const scan = () => {
      const found = [...root.querySelectorAll<HTMLElement>(ROWS)];
      const key = found.map((element) => element.getAttribute("data-login-row") ?? `#${element.getAttribute("data-secret-row")}`).join("\n");
      setElements((now) => (now.length === found.length && now.every((element, index) => element === found[index]) ? now : found));
      if (key === shown) return;
      shown = key;
      if (!found.length) return;
      void listVault().then((answer) => setItems({ logins: answer.logins ?? [], secrets: answer.secrets ?? [] })).catch(() => {});
    };
    scan();
    const observer = new MutationObserver(scan);
    observer.observe(root, { childList: true, subtree: true });
    return () => observer.disconnect();
  }, []);
  if (!items) return null;
  return <>
    {rowsFor(elements, items.logins, items.secrets).map((row) => <Columns key={row.item.kind === "login" ? row.item.login.id : row.item.secret.id} row={row} />)}
    <VaultStats logins={items.logins} secrets={items.secrets} />
    <VaultTableHead />
    <VaultFilterCounts logins={items.logins.length} secrets={items.secrets.length} />
  </>;
}

interface Stat { value: number; label: string }

/** The Version 6 strip over the saved list: what is saved, what has 2-step sign-in and what a bot has used. */
export function vaultStats(logins: readonly LoginSummary[], secrets: ReadonlyArray<{ lastUsedAt?: number | null }>): Stat[] {
  const total = logins.length + secrets.length;
  return [
    { value: total, label: total === 1 ? "item saved" : "items saved" },
    { value: logins.filter((login) => login.hasTotp).length, label: "with 2-step sign-in" },
    { value: [...logins, ...secrets].filter((item) => item.lastUsedAt).length, label: "used by a bot" },
  ];
}

type Where = "before" | "after" | "prepend";

/** A host element of ours kept beside (or first inside) the element `selector` finds, while it exists. */
function usePlaced(name: string, tag: string, selector: string, where: Where): HTMLElement | null {
  const [host, setHost] = useState<HTMLElement | null>(null);
  useLayoutEffect(() => {
    const root = document.querySelector<HTMLElement>('[data-look="settings"]');
    if (!root) return;
    const element = document.createElement(tag);
    element.setAttribute(name, "");
    const place = () => {
      observer.disconnect();
      const at = root.querySelector(selector);
      if (!at) element.remove();
      else if ((where === "before" ? at.previousElementSibling : where === "after" ? at.nextElementSibling : at.firstElementChild) !== element) {
        if (where === "before") at.before(element);
        else if (where === "after") at.after(element);
        else at.prepend(element);
      }
      setHost(at ? element : null);
      observer.observe(root, { childList: true, subtree: true });
    };
    const observer = new MutationObserver(place);
    place();
    return () => { observer.disconnect(); element.remove(); setHost(null); };
  }, [name, tag, selector, where]);
  return host;
}

const SAVED = '[data-vault] > [data-settings-block="saved-list"]';

function VaultStats({ logins, secrets }: { logins: LoginSummary[]; secrets: Array<VaultSecret | LinkedSecret> }) {
  const host = usePlaced("data-g99-vault-stats", "div", SAVED, "before");
  if (!host || !english() || (!logins.length && !secrets.length)) return null;
  return createPortal(vaultStats(logins, secrets).map(({ value, label }) => <div key={label}><strong>{value}</strong><span>{label}</span></div>), host);
}

function VaultTableHead() {
  const host = usePlaced("data-g99-vault-head", "div", `${SAVED} > [data-settings-rows]`, "prepend");
  if (!host || !english()) return null;
  return createPortal(<><span>Name</span><span>Type</span><span>Used by</span><span>Last used</span></>, host);
}

export function VaultNote() {
  const host = usePlaced("data-g99-vault-note", "p", SAVED, "after");
  if (!host || !english()) return null;
  return createPortal(<>
    <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M6 11h12v9H6z M9 11V8a3 3 0 016 0v3" /></svg>
    Values are encrypted on this server. A bot fills a saved login in on the site’s sign-in page and never reads the password back to you or to another bot.
  </>, host);
}

function VaultFilterCounts({ logins, secrets }: { logins: number; secrets: number }) {
  useEffect(() => {
    const counts: Record<string, number> = { all: logins + secrets, logins, secrets };
    const root = document.querySelector<HTMLElement>('[data-look="settings"]');
    if (!root) return;
    const mark = () => {
      for (const button of root.querySelectorAll<HTMLElement>("[data-vault] button[data-vault-filter]")) {
        const count = counts[button.getAttribute("data-vault-filter") ?? ""];
        const next = count === undefined ? null : String(count);
        if (button.getAttribute("data-g99-count") === next) continue;
        if (next === null) button.removeAttribute("data-g99-count");
        else button.setAttribute("data-g99-count", next);
      }
    };
    mark();
    const observer = new MutationObserver(mark);
    observer.observe(root, { childList: true, subtree: true });
    return () => {
      observer.disconnect();
      root.querySelectorAll("[data-g99-count]").forEach((button) => button.removeAttribute("data-g99-count"));
    };
  }, [logins, secrets]);
  return null;
}

/** Upstream's search box drawn beside Add to Vault: typing here types into upstream's own box, which filters the list. */
export function VaultSearch() {
  const host = usePlaced("data-g99-vault-search", "span", `${SAVED}:has([data-vault-search]) > div:first-child [data-settings-actions]`, "prepend");
  const [value, setValue] = useState("");
  if (!host) return null;
  const type = (next: string) => {
    setValue(next);
    const input = document.querySelector<HTMLInputElement>(`${SAVED} input[data-vault-search]`);
    if (!input) return;
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set?.call(input, next);
    input.dispatchEvent(new Event("input", { bubbles: true }));
  };
  const upstream = document.querySelector<HTMLInputElement>(`${SAVED} input[data-vault-search]`);
  return createPortal(
    <input type="search" value={value} onChange={(event) => type(event.target.value)} placeholder={upstream?.placeholder ?? ""} aria-label={upstream?.getAttribute("aria-label") ?? upstream?.placeholder ?? ""} />,
    host);
}

function english(): boolean {
  return activeLocale().toLowerCase().startsWith("en");
}

function Columns({ row }: { row: Row }) {
  const [hosts, setHosts] = useState<{ cols: HTMLElement; line: HTMLElement } | null>(null);
  useLayoutEffect(() => {
    const text = row.element.firstElementChild?.querySelector<HTMLElement>(":scope > div.min-w-0");
    if (!text) return;
    const cols = document.createElement("div");
    cols.setAttribute("data-g99-vault-cols", "");
    text.after(cols);
    const line = document.createElement("div");
    line.setAttribute("data-g99-vault-line", "");
    text.appendChild(line);
    row.element.setAttribute("data-g99-vault-row", "");
    setHosts({ cols, line });
    return () => { cols.remove(); line.remove(); row.element.removeAttribute("data-g99-vault-row"); };
  }, [row.element]);
  if (!hosts) return null;
  const item = row.item;
  const bots = item.kind === "login" ? item.login.bots : item.secret.bots;
  const at = item.kind === "login" ? item.login.lastUsedAt : item.secret.lastUsedAt;
  return <>
    {createPortal(english() ? "Value hidden" : item.kind === "secret" ? secretLine(item.secret) : loginLine(item.login), hosts.line)}
    {createPortal(<>
      <span data-g99-vault-type="">{item.kind === "login" ? "Login" : "Key"}</span>
      <Who bots={bots} />
      <span data-g99-vault-used="">{at ? t("settings.logins.used", { when: relativeTime(at) }) : t("settings.logins.neverUsed")}</span>
    </>, hosts.cols)}
  </>;
}

function loginLine(login: LoginSummary): string {
  const elsewhere = login.hosts.filter((host) => host !== login.site);
  if (elsewhere.length) return `Login, also works on ${elsewhere.join(", ")}`;
  return login.username ? `Login · ${login.username}` : "Login";
}

function secretLine(secret: VaultSecret | LinkedSecret): string {
  const source = t(sourceKey(secret));
  return english() ? `Key, ${source.charAt(0).toLowerCase()}${source.slice(1)}` : source;
}

function sourceKey(secret: VaultSecret | LinkedSecret) {
  if (secret.source === "card") return "settings.logins.source.card";
  if (secret.source === "settings") return "settings.logins.source.settings";
  if (secret.source !== "linked") return "settings.logins.source.1password";
  if (secret.provider === "bitwarden") return "settings.logins.source.bitwarden";
  if (secret.provider === "bitwarden-secrets") return "settings.logins.source.bitwardenSecrets";
  return "settings.logins.source.1password";
}

function Who({ bots }: { bots: LoginBots }) {
  const all = useBotsApartFromTurns();
  if (bots === "all") return <span data-g99-vault-who="">Any bot</span>;
  const chosen = bots.flatMap((id) => all.find((bot) => bot.id === id) ?? []);
  const first = chosen[0];
  if (!first) return <span data-g99-vault-who="">{t("settings.logins.noBots")}</span>;
  return (
    <span data-g99-vault-who="" title={chosen.map((bot) => bot.name).join(", ")}>
      <BotAvatar bot={first} size={22} />
      <span className="truncate">{first.name}{chosen.length > 1 ? ` +${chosen.length - 1}` : ""}</span>
    </span>
  );
}
