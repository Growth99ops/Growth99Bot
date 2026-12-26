import { useEffect, useRef, useSyncExternalStore, type FormEvent } from "react";

import { DesktopWorkspaceSwitcher } from "@/components/DesktopWorkspaceSwitcher";
import { readSkin, subscribeSkin, THEME_SKINS } from "@/lib/skins";
import { productName } from "@/lib/brand";
import { t } from "@/lib/i18n";
import type { EnvironmentDescriptor } from "@/lib/session";
import { codeReady, openInAppLink, pairIntro, pairTitle, phoneBrowser, teamPage, unencryptedPublic } from "@/pair/PairPage";
import { Growth99Logo } from "../../rail/Growth99Logo";
import { Growth99Robot, type RobotBot } from "../team-apps-usage/Growth99Robot";

/** Upstream's sign-in page state and actions (src/pair/PairPage.tsx), which this card only draws. */
export interface SignInPage {
  environment: EnvironmentDescriptor | null;
  connected: boolean;
  /** Signed in already, with a link made on the person's own server: the code signs this browser in once more. */
  pairsAgain: boolean;
  /** Just signed in, and where the page goes next. */
  joined: { to: string; name: string } | null;
  opening: boolean;
  initialCode: string | null;
  reason: string | null;
  mode: "email" | "code";
  sent: boolean;
  busy: boolean;
  error: string | null;
  email: string;
  otp: string;
  code: string;
  label: string;
  problem: string | null;
  hint: "command" | "app" | "reopen" | null;
  setEmail(value: string): void;
  setOtp(value: string): void;
  setSent(value: boolean): void;
  setCode(value: string): void;
  setLabel(value: string): void;
  newAttempt(): void;
  submitEmail(event: FormEvent): void;
  submitCode(event: FormEvent): void;
  switchMode(mode: "email" | "code"): void;
}

/** The Growth99 sign-in card shows under the Growth99 skins. */
export function useGrowth99SignIn(): boolean {
  const skin = useSyncExternalStore(subscribeSkin, readSkin, readSkin);
  return skin === THEME_SKINS.dark || skin === THEME_SKINS.light;
}

const host = () => (typeof location === "undefined" ? "" : location.host);

function Field({ id, label, children }: { id: string; label: string; children: React.ReactNode }) {
  return (
    <div className="g99-signin-field">
      <label htmlFor={id}>{label}</label>
      {children}
    </div>
  );
}

const MAIL = "M4 6h16v12H4z M4 7l8 6 8-6";
const LOCK = "M6 11h12v9H6z M9 11V8a3 3 0 016 0v3";

/** What the side of the page says. It is the same for everyone and names nothing on this server: nobody has signed in
 * yet, so the server's bots, runs and activity must not show here. */
const ASIDE: ReadonlyArray<{ bot: RobotBot; title: string; line: string }> = [
  { bot: { name: "a", color: "blue", mascotExpression: "working" }, title: "Bots work while you're away", line: "Scans, reports and alerts, on their own schedules" },
  { bot: { name: "b", color: "cyan", mascotExpression: "happy" }, title: "They tell you what they finished", line: "Every result lands in your Inbox" },
  { bot: { name: "c", color: "pink", mascotExpression: "listening" }, title: "They ask when they need you", line: "A sign-in, an answer or a quick fix" },
];

function Icon({ d }: { d: string }) {
  return <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d={d} /></svg>;
}

function SignInAside() {
  return (
    <aside className="g99-signin-aside" aria-label="About Growth99 bots">
      <div>
        <p className="g99-signin-aside-eyebrow">Growth99 bots</p>
        <h2>Your bots keep Growth99 running</h2>
      </div>
      <ul>
        {ASIDE.map((item) => (
          <li key={item.title}>
            <span className="g99-signin-aside-face"><Growth99Robot bot={item.bot} size={30} /></span>
            <span>
              <span className="g99-signin-aside-title">{item.title}</span>
              <span className="g99-signin-aside-line">{item.line}</span>
            </span>
          </li>
        ))}
      </ul>
      <p className="g99-signin-aside-foot">Sign in to see what yours are doing right now.</p>
    </aside>
  );
}

/** The design's sign-in page: email first wherever the server offers it, the pairing code a link away. */
export function Growth99SignIn({ page }: { page: SignInPage }) {
  const { environment, mode, sent, email, joined } = page;
  const emailOffered = environment?.capabilities.emailSignIn === true;
  const cloudHome = environment?.capabilities.cloudHome === true;
  const team = environment?.capabilities.cloudTeam === true;
  const chose = useRef(false);
  useEffect(() => {
    if (chose.current || !emailOffered || page.initialCode) return;
    chose.current = true;
    if (mode !== "email") page.switchMode("email");
  }, [emailOffered, mode, page]);

  const title = team || cloudHome ? pairTitle(environment, mode) : "Sign in to your bots";
  const intro = mode === "email" && !sent && !cloudHome ? "We'll email you a one-time code. No password to remember." : pairIntro({ mode, sent, email, cloudHome });
  const where = typeof location === "undefined" ? null : location;
  const teamLink = !page.connected ? teamPage(environment) : null;

  return (
    <main className="g99-signin">
      <div className="g99-signin-switcher"><DesktopWorkspaceSwitcher /></div>
      <div className="g99-signin-side">
      <div className="g99-signin-card">
        <div className="g99-signin-brand"><Growth99Logo size={38} /><span>Growth99</span></div>
        {where && unencryptedPublic(where) && <p role="alert" className="g99-signin-warn">{t("pair.notEncrypted")}</p>}
        {joined ? (
          <div role="status" data-pair-joined="">
            <h1>{t("pair.joined", { name: joined.name })}</h1>
            <p className="g99-signin-sub">{t("pair.joinedBrowser")}</p>
            <p className="g99-signin-sub"><a href={joined.to}>{t("pair.openNow")}</a></p>
          </div>
        ) : page.opening ? (
          <h1 role="status">{cloudHome ? t("pair.openingCloud") : t("pair.connectingTo", { name: environment?.label ?? t("pair.thisOpenMausBot") })}</h1>
        ) : (
          <>
            <h1>{title}</h1>
            <p className="g99-signin-sub">{intro}</p>
            {page.reason && !page.connected && <p className="g99-signin-sub">{page.reason}</p>}
            {teamLink && <a className="g99-signin-primary" href={teamLink}>{t("pair.team.open", { team: environment!.label })}</a>}
          </>
        )}
        {page.connected && !page.opening && !joined && <p className="g99-signin-sub">{t("pair.alreadyConnected")} <a href="/">{t("pair.openApp")}</a></p>}
        {page.opening || joined || (page.connected && !page.pairsAgain) ? null : mode === "email" ? (
          <form className="g99-signin-form" onSubmit={page.submitEmail}>
            <Field id="signin-email" label="Work email">
              <span className="g99-signin-input">
                <Icon d={MAIL} />
                <input id="signin-email" type="email" value={email} placeholder="name@company.com" autoComplete="email" inputMode="email" spellCheck={false}
                  onChange={(event) => { page.setEmail(event.target.value); page.setSent(false); page.setOtp(""); }} />
              </span>
            </Field>
            {sent && (
              <>
                <Field id="signin-code" label={t("pair.emailCode")}>
                  <input id="signin-code" value={page.otp} placeholder="12345678" autoComplete="one-time-code" inputMode="numeric" spellCheck={false}
                    className="g99-signin-code" onChange={(event) => page.setOtp(event.target.value)} />
                </Field>
                <Field id="signin-label" label={t("pair.deviceLabel")}>
                  <input id="signin-label" value={page.label} maxLength={80} onChange={(event) => page.setLabel(event.target.value)} />
                </Field>
              </>
            )}
            {page.error && <p role="alert" className="g99-signin-error">{page.error}</p>}
            <button type="submit" className="g99-signin-primary" disabled={page.busy || !email.includes("@") || (sent && page.otp.replace(/\D/g, "").length < 8)}>
              {page.busy ? t(sent ? "pair.signingIn" : "pair.sending") : sent ? t("pair.signIn") : "Email me a code"}
            </button>
            {sent && <button type="button" className="g99-signin-link" onClick={() => page.setSent(false)}>{t("pair.resend")}</button>}
            <p className="g99-signin-box"><Icon d={LOCK} /><span>{`Only people an admin has invited can sign in to ${host()}.`}</span></p>
            <p className="g99-signin-note">Trouble signing in? <strong>Ask your admin for a new invite</strong></p>
            <button type="button" className="g99-signin-link" onClick={() => page.switchMode("code")}>{t("pair.useCode")}</button>
          </form>
        ) : (
          <form className="g99-signin-form" onSubmit={page.submitCode}>
            <Field id="pair-code" label={t("pair.code")}>
              <input id="pair-code" value={page.code} placeholder="XXXX-XXXX-XXXX" autoComplete="one-time-code" autoCapitalize="characters" spellCheck={false}
                className="g99-signin-code" aria-describedby={page.initialCode && page.code === page.initialCode ? "pair-code-from-link" : undefined}
                onChange={(event) => { page.setCode(event.target.value); page.newAttempt(); }} />
            </Field>
            {page.initialCode && page.code === page.initialCode && <p id="pair-code-from-link" className="g99-signin-note">{t("pair.fromLink")}</p>}
            <Field id="pair-label" label={t("pair.deviceLabel")}>
              <input id="pair-label" value={page.label} maxLength={80} onChange={(event) => page.setLabel(event.target.value)} />
            </Field>
            {page.problem ? <p role="alert" className="g99-signin-error">{page.problem}</p> : page.error ? <p className="g99-signin-error">{page.error}</p> : null}
            <button type="submit" className="g99-signin-primary" disabled={page.busy || !codeReady(page.code)}>{t(page.busy ? "pair.connecting" : "pair.connect")}</button>
            {where?.origin && phoneBrowser() && (
              <p className="g99-signin-note">{t("pair.onPhone")} <a href={openInAppLink(where.origin, page.code)}>{t("pair.openInApp", { app: productName() })}</a></p>
            )}
            {page.hint === "command" && <p className="g99-signin-note">{t("pair.noCode")} <code>npx openmausbot pair</code></p>}
            {page.hint && page.hint !== "command" && <p className="g99-signin-note">{t(page.hint === "app" ? "pair.noCode.app" : "pair.noCode.reopen", { app: productName() })}</p>}
            {emailOffered && <button type="button" className="g99-signin-link" onClick={() => page.switchMode("email")}>{t("pair.useEmail")}</button>}
          </form>
        )}
      </div>
      </div>
      <SignInAside />
    </main>
  );
}
