import { useEffect, useRef, useSyncExternalStore, type FormEvent } from "react";

import { DesktopWorkspaceSwitcher } from "@/components/DesktopWorkspaceSwitcher";
import { readSkin, subscribeSkin, THEME_SKINS } from "@/lib/skins";
import { productName } from "@/lib/brand";
import { t } from "@/lib/i18n";
import type { EnvironmentDescriptor } from "@/lib/session";
import { codeReady, openInAppLink, pairIntro, pairTitle, phoneBrowser, teamPage, unencryptedPublic } from "@/pair/PairPage";
import { Growth99Logo } from "../../rail/Growth99Logo";

/** Upstream's sign-in page state and actions (src/pair/PairPage.tsx), which this card only draws. */
export interface SignInPage {
  environment: EnvironmentDescriptor | null;
  connected: boolean;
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

/** The design's sign-in card: email first wherever the server offers it, the pairing code a link away. */
export function Growth99SignIn({ page }: { page: SignInPage }) {
  const { environment, mode, sent, email } = page;
  const emailOffered = environment?.capabilities.emailSignIn === true;
  const cloudHome = environment?.capabilities.cloudHome === true;
  const team = environment?.capabilities.cloudTeam === true;
  const chose = useRef(false);
  useEffect(() => {
    if (chose.current || !emailOffered || page.initialCode) return;
    chose.current = true;
    if (mode !== "email") page.switchMode("email");
  }, [emailOffered, mode, page]);

  const title = team || cloudHome ? pairTitle(environment, mode) : "Sign in to Growth99";
  const intro = mode === "email" && !sent && !cloudHome ? "We email you a one-time code." : pairIntro({ mode, sent, email, cloudHome });
  const where = typeof location === "undefined" ? null : location;
  const teamLink = !page.connected ? teamPage(environment) : null;

  return (
    <main className="g99-signin">
      <div className="g99-signin-switcher"><DesktopWorkspaceSwitcher /></div>
      <div className="g99-signin-card">
        <span className="g99-float"><Growth99Logo size={64} /></span>
        {where && unencryptedPublic(where) && <p role="alert" className="g99-signin-warn">{t("pair.notEncrypted")}</p>}
        {page.opening ? (
          <h1 role="status">{cloudHome ? t("pair.openingCloud") : t("pair.connectingTo", { name: environment?.label ?? t("pair.thisOpenMausBot") })}</h1>
        ) : (
          <>
            <h1>{title}</h1>
            <p className="g99-signin-sub">{cloudHome ? intro : `${host()} · ${intro}`}</p>
            {page.reason && !page.connected && <p className="g99-signin-sub">{page.reason}</p>}
            {teamLink && <a className="g99-signin-primary" href={teamLink}>{t("pair.team.open", { team: environment!.label })}</a>}
          </>
        )}
        {page.opening ? null : page.connected ? (
          <p className="g99-signin-sub">{t("pair.alreadyConnected")} <a href="/">{t("pair.openApp")}</a></p>
        ) : mode === "email" ? (
          <form className="g99-signin-form" onSubmit={page.submitEmail}>
            <Field id="signin-email" label="Work email">
              <input id="signin-email" type="email" value={email} placeholder="name@company.com" autoComplete="email" inputMode="email" spellCheck={false}
                onChange={(event) => { page.setEmail(event.target.value); page.setSent(false); page.setOtp(""); }} />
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
              {page.busy ? t(sent ? "pair.signingIn" : "pair.sending") : sent ? t("pair.signIn") : "Send me a code"}
            </button>
            {sent && <button type="button" className="g99-signin-link" onClick={() => page.setSent(false)}>{t("pair.resend")}</button>}
            <p className="g99-signin-note">Only people an admin invited can sign in.</p>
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
    </main>
  );
}
