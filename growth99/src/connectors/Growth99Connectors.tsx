// Growth99 customization: cards for Google Analytics, Search Console, Merchant Center, BigQuery and Cloudflare in Apps,
// each with its accounts, "Add another account", Connect again and Remove. Each account is a URL MCP server of its own.
import { useCallback, useEffect, useRef, useState } from "react";
import { Check, Loader2, Plus, ShoppingBag } from "lucide-react";
import { api } from "@/state/store";
import { openExternalLink } from "@/lib/app-links";
import { reserveConnectionPage } from "@/lib/connector-oauth";
import { completeMcpSignIn, mcpSignInLink, runMcpSignIn, type McpSignInStatus } from "@/lib/mcp-sign-in";
import { accountLabel, connectorAt, connectorServerName, GROWTH99_CONNECTORS, type Growth99Connector } from "../../shared/connectors";
import { AppMark } from "@/components/ServiceIcon";
import { signedInAdmin } from "../me";
import { CONNECTOR_LOGOS } from "./logos";

const pill = "inline-flex h-7 min-w-[64px] shrink-0 items-center justify-center gap-2 rounded-full bg-control/80 px-3 text-[13px] font-medium leading-5 text-ink transition-colors hover:bg-raised-hover disabled:opacity-40";
const quiet = "inline-flex h-7 shrink-0 items-center gap-1 rounded-full px-2 text-[12px] font-medium text-ink-secondary transition-colors hover:bg-raised-hover hover:text-ink disabled:opacity-40";
const field = "h-8 w-full min-w-0 rounded-lg bg-inset px-2.5 text-[13px] text-ink placeholder:text-ink-secondary focus:outline-none focus:ring-1 focus:ring-accent/50";
const link = "text-[12px] text-accent-text underline underline-offset-2";


interface Account {
  name: string;
  enabled: boolean;
  auth?: "signed-in" | "needs-sign-in";
  oauth?: { clientId?: string };
}

/** The Google app a Google connector signs in with: the Google card's, or one another Google connector account holds. */
interface GoogleApp {
  ready: boolean;
  /** The return address to register on a Google app of the "Web application" type. */
  redirectUri: string | null;
}

type Listing = "all" | "connected" | "mcp";

const connectedAccount = (account: Account) => account.enabled && account.auth !== "needs-sign-in";

function matches(connector: Growth99Connector, search: string): boolean {
  const query = search.trim().toLowerCase();
  return !query || `${connector.label} ${connector.description} ${connector.keywords}`.toLowerCase().includes(query);
}

/** Admins only: adding, signing in and removing a shared MCP server are admins' on the server. */
export function Growth99Connectors({ refreshKey, search, listing, category }: { refreshKey: number; search: string; listing: Listing; category: string | null }) {
  const [servers, setServers] = useState<Array<Account & { url?: string; type?: string }> | null>(null);
  const [google, setGoogle] = useState<{ cardApp: boolean; redirectUri: string | null } | null>(null);
  const mounted = useRef(true);
  const admin = signedInAdmin();

  const load = useCallback(async () => {
    try {
      const [listed, google] = await Promise.all([
        api("/api/mcp/servers") as Promise<{ servers?: Array<Account & { url?: string; type?: string }> }>,
        (api("/api/mcp/google") as Promise<{ app?: { source?: string }; redirectUri?: string }>).catch(() => null),
      ]);
      if (!mounted.current) return;
      setServers(Array.isArray(listed?.servers) ? listed.servers : []);
      setGoogle({ cardApp: google?.app?.source === "own", redirectUri: typeof google?.redirectUri === "string" ? google.redirectUri : null });
    } catch {
      if (mounted.current) setServers([]);
    }
  }, []);

  useEffect(() => {
    mounted.current = true;
    if (admin) void load();
    return () => { mounted.current = false; };
  }, [admin, load, refreshKey]);

  if (!admin || servers === null || listing === "mcp") return null;
  const taken = new Set(servers.map((server) => server.name));
  const googleApp: GoogleApp | null = google && {
    ready: google.cardApp || servers.some((server) => connectorAt(server)?.google && server.oauth?.clientId),
    redirectUri: google.redirectUri,
  };
  return (
    <>
      {GROWTH99_CONNECTORS.map((connector) => {
        const accounts = servers.filter((server) => connectorAt(server) === connector);
        if (!matches(connector, search) || (listing === "connected" && !accounts.some(connectedAccount))) return null;
        if (category !== null && !category.toLowerCase().startsWith(connector.category)) return null;
        return <ConnectorCard key={connector.id} connector={connector} accounts={accounts} taken={taken} googleApp={googleApp} onChanged={load} />;
      })}
    </>
  );
}

interface CardProps {
  connector: Growth99Connector;
  accounts: Account[];
  taken: ReadonlySet<string>;
  googleApp: GoogleApp | null;
  onChanged: () => Promise<void>;
}

function ConnectorCard({ connector, accounts, taken, googleApp, onChanged }: CardProps) {
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [flow, setFlow] = useState<McpSignInStatus | null>(null);
  const [callbackUrl, setCallbackUrl] = useState("");
  const [adding, setAdding] = useState(false);
  const [accountName, setAccountName] = useState("");
  const [removing, setRemoving] = useState<string | null>(null);
  const [appId, setAppId] = useState("");
  const [appSecret, setAppSecret] = useState("");
  const [appOpen, setAppOpen] = useState(false);
  const signIn = useRef<{ controller: AbortController; name: string; complete?: (result: McpSignInStatus) => void } | null>(null);
  const mounted = useRef(true);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; signIn.current?.controller.abort(); }; }, []);

  const logo = CONNECTOR_LOGOS[connector.id];
  const needsGoogleApp = connector.google !== undefined && googleApp?.ready === false;
  const appEntered = appId.trim().length > 0 && appSecret.trim().length > 0;
  const blocked = connector.google !== undefined && (googleApp === null || (needsGoogleApp && !appEntered));
  const connected = accounts.some(connectedAccount);
  const waiting = busy !== null && flow !== null;

  const connect = async (existing: string | null) => {
    if (busy !== null || blocked) return;
    const name = existing ?? connectorServerName(connector, accounts.length ? accountName : "", taken);
    const launch = reserveConnectionPage();
    const controller = new AbortController();
    signIn.current = { controller, name };
    setBusy(name);
    setError(null);
    setFlow(null);
    setCallbackUrl("");
    let created = false;
    try {
      if (!existing) {
        await api("/api/mcp/servers", { method: "POST", body: JSON.stringify({ name, type: "http", url: connector.url, enabled: false,
          ...(needsGoogleApp && connector.google ? { oauth: { clientId: appId.trim(), clientSecret: appSecret.trim(), scopes: [...connector.google.scopes] } } : {}) }) });
        created = true;
      }
      const result = await runMcpSignIn(name, {
        api, signal: controller.signal,
        open: async (url) => { if (!await launch.open(url) && mounted.current && !controller.signal.aborted) setError("Your browser blocked the sign-in page. Use Open sign-in again."); },
        onStarted: (started, complete) => { if (signIn.current?.controller === controller) signIn.current.complete = complete; if (mounted.current) setFlow(started); },
      });
      if (controller.signal.aborted) throw new DOMException("cancelled", "AbortError");
      if (result.phase !== "succeeded") {
        if (result.phase !== "cancelled" && mounted.current) setError(result.message || "The sign-in didn't finish. Try again.");
        if (created) await api(`/api/mcp/servers/${encodeURIComponent(name)}`, { method: "DELETE" }).catch(() => undefined);
        return;
      }
      if (mounted.current) setFlow({ ...result, phase: "succeeded" });
      const tested = await api(`/api/mcp/servers/${encodeURIComponent(name)}/test`, { method: "POST" }).catch((cause: unknown) => ({ ok: false, error: cause instanceof Error ? cause.message : String(cause) })) as { ok?: boolean; error?: string };
      if (!tested?.ok) {
        if (mounted.current) setError(`Signed in, but ${connector.label} didn't answer: ${tested?.error || "no tools"}. It stays off until it does.`);
        return;
      }
      await api(`/api/mcp/servers/${encodeURIComponent(name)}`, { method: "PATCH", body: JSON.stringify({ enabled: true }) });
      if (mounted.current) { setAdding(false); setAccountName(""); }
    } catch (cause) {
      if (created && controller.signal.aborted) await api(`/api/mcp/servers/${encodeURIComponent(name)}`, { method: "DELETE" }).catch(() => undefined);
      if (mounted.current && !controller.signal.aborted) setError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      launch.cancel();
      if (signIn.current?.controller === controller) signIn.current = null;
      if (mounted.current) { setBusy(null); setFlow(null); }
      await onChanged();
    }
  };

  const completePasted = async () => {
    const current = signIn.current;
    if (!current || !flow?.flowId || !callbackUrl.trim()) return;
    try {
      const result = await completeMcpSignIn(current.name, flow.flowId, callbackUrl.trim(), api);
      current.complete?.(result);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    }
  };

  const remove = async (name: string) => {
    setBusy(name);
    setError(null);
    try {
      await api(`/api/mcp/servers/${encodeURIComponent(name)}`, { method: "DELETE" });
    } catch (cause) {
      if (mounted.current) setError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      if (mounted.current) { setBusy(null); setRemoving(null); }
      await onChanged();
    }
  };

  return (
    <div data-app-tile={connector.id} data-g99-connector={connector.id} className="flex min-w-0 flex-col rounded-xl px-2 py-2 transition-colors hover:bg-raised/40">
      <div className="flex items-center gap-3">
        {logo ? <AppMark logo={logo} className="size-10 shrink-0" />
          : <span aria-hidden="true" className="inline-flex size-10 shrink-0 items-center justify-center" style={{ color: "#4285F4" }}><ShoppingBag size={28} strokeWidth={1.8} /></span>}
        <div className="min-w-0 flex-1">
          <div className="flex min-w-0 items-center gap-1.5">
            <span className="truncate text-[14px] font-semibold leading-5 text-ink">{connector.label}</span>
            {connected && <Check size={13} strokeWidth={2.5} className="shrink-0 text-success" aria-label="Connected" />}
          </div>
          <p className="truncate text-[13px] leading-[18px] text-ink-secondary" title={connector.description}>{connector.description}</p>
        </div>
        {waiting ? (
          <button type="button" onClick={() => signIn.current?.controller.abort()} className={pill}>Cancel</button>
        ) : accounts.length === 0 && (
          <button type="button" disabled={busy !== null || blocked} onClick={() => void connect(null)} className={pill}>
            {busy ? <Loader2 size={14} className="animate-spin" /> : "Connect"}
          </button>
        )}
      </div>
      <div className="ps-[52px]">
        {needsGoogleApp && accounts.length === 0 && !appOpen && (
          <p className="mt-1 text-[12px] text-ink-secondary">
            Needs a Google app. <button type="button" onClick={() => setAppOpen(true)} className={link}>Set up</button>
          </p>
        )}
        {needsGoogleApp && accounts.length === 0 && appOpen && (
          <div data-g99-connector-google-app className="mt-1.5 flex flex-col gap-1.5 text-[12px] leading-relaxed text-ink-secondary">
            <p>
              Google signs in only apps registered with it. Use the Google app from the Google card, or enter one here once: every
              Google connector uses it. In Google Cloud, turn on this product's API for that app's project
              {googleApp?.redirectUri ? <>, and add <code className="select-all break-all text-ink">{googleApp.redirectUri}</code> as an authorized redirect URI</> : null}.
            </p>
            <input value={appId} onChange={(event) => setAppId(event.target.value)} className={field} autoComplete="off" spellCheck={false}
              placeholder="Client ID" aria-label="Google app client ID" />
            <input type="password" value={appSecret} onChange={(event) => setAppSecret(event.target.value)} className={field} autoComplete="off"
              placeholder="Client secret" aria-label="Google app client secret" />
          </div>
        )}
        {accounts.length > 0 && (
          <ul aria-label={`${connector.label} accounts`} className="mt-1.5 flex flex-col">
            {accounts.map((account) => {
              const ok = connectedAccount(account);
              const expired = account.enabled && account.auth === "needs-sign-in";
              return (
                <li key={account.name} data-g99-connector-account={account.name} className="flex min-h-9 items-center gap-2 py-0.5">
                  <div className="min-w-0 flex-1">
                    <div className="flex min-w-0 items-center gap-1.5 text-[13px] text-ink">
                      <span className="truncate font-medium" title={`Bots see it as ${account.name}`}>{accountLabel(connector, account.name)}</span>
                      {ok && <span className="shrink-0 text-[12px] text-success">Connected</span>}
                    </div>
                    <p className={expired ? "text-[12px] leading-snug text-warning" : "truncate text-[12px] leading-snug text-ink-secondary"}>
                      {expired ? "This sign-in expired. Connect again to restore it." : ok ? `Bots see it as ${account.name}` : "Not signed in."}
                    </p>
                  </div>
                  {removing === account.name ? (
                    <span className="flex shrink-0 items-center gap-1">
                      <button type="button" disabled={busy !== null} onClick={() => void remove(account.name)} className={`${quiet} text-danger hover:text-danger`}>Remove</button>
                      <button type="button" onClick={() => setRemoving(null)} className={quiet}>Keep</button>
                    </span>
                  ) : (
                    <span className="flex shrink-0 items-center gap-1">
                      {!ok && <button type="button" disabled={busy !== null || blocked} onClick={() => void connect(account.name)} className={pill}>{busy === account.name ? <Loader2 size={14} className="animate-spin" /> : "Connect again"}</button>}
                      <button type="button" disabled={busy !== null} onClick={() => setRemoving(account.name)} className={quiet} aria-label={`Remove ${accountLabel(connector, account.name)}`}>Remove</button>
                    </span>
                  )}
                </li>
              );
            })}
          </ul>
        )}
        {accounts.length > 0 && !adding && (
          <button type="button" disabled={busy !== null || blocked} onClick={() => setAdding(true)} className={`${quiet} -ms-2 mt-0.5`}>
            <Plus size={13} aria-hidden="true" /> Add another account
          </button>
        )}
        {adding && (
          <form data-g99-connector-add className="mt-1.5 flex items-center gap-1.5" onSubmit={(event) => { event.preventDefault(); void connect(null); }}>
            <input autoFocus value={accountName} onChange={(event) => setAccountName(event.target.value)} maxLength={40} className={field}
              placeholder="Account name, like the clinic or brand" aria-label={`Name for the new ${connector.label} account`} />
            <button type="submit" disabled={busy !== null || !accountName.trim()} className={pill}>{busy ? <Loader2 size={14} className="animate-spin" /> : "Connect"}</button>
            <button type="button" disabled={busy !== null} onClick={() => { setAdding(false); setAccountName(""); }} className={quiet}>Cancel</button>
          </form>
        )}
        {waiting && (
          <div role="status" className="mt-1.5 flex flex-col gap-1.5 text-[12px] text-ink-secondary">
            <p className="flex items-center gap-2">
              <Loader2 size={12} className="shrink-0 animate-spin" aria-hidden="true" />
              <span>{flow?.phase === "succeeded" ? `Checking ${connector.label}…` : "Finish signing in in your browser."}</span>
              {flow?.authorizationUrl && mcpSignInLink(flow.authorizationUrl) && (
                <button type="button" onClick={() => void openExternalLink(flow.authorizationUrl!).catch(() => setError("Couldn't open the sign-in page."))} className={link}>Open sign-in again</button>
              )}
            </p>
            {flow?.flowId && flow.pasteBack && flow.phase === "waiting" && (
              <form className="flex flex-col gap-1.5" onSubmit={(event) => { event.preventDefault(); void completePasted(); }}>
                <span className="leading-relaxed text-ink">After you allow access, your browser shows a page that doesn't load. Copy its address and paste it here.</span>
                <input type="text" value={callbackUrl} onChange={(event) => setCallbackUrl(event.target.value)} autoComplete="off" spellCheck={false}
                  aria-label="Address of the page after sign-in" placeholder="http://127.0.0.1:…/mcp-oauth/callback?…" className={field} />
                <button type="submit" disabled={!callbackUrl.trim()} className={`${pill} self-start`}>Finish sign-in</button>
              </form>
            )}
          </div>
        )}
        {error && <p role="alert" className="mt-1.5 text-[12px] leading-relaxed text-danger">{error}</p>}
      </div>
    </div>
  );
}
