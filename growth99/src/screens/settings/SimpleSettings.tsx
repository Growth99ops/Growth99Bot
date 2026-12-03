// Growth99 customization: Settings while Advanced mode is off. Four sections (Account, Connected tools, Usage, Saved
// logins & keys) and the Advanced mode switch; upstream's other pages are not rendered at all until it is on.
import { useEffect, useRef, useState, type ReactNode } from "react";
import { BarChart3, ChevronLeft, ChevronRight, KeyRound, LayoutGrid, Plug, UserRound, X } from "lucide-react";

import { SettingsLook, Switch } from "@/components/SettingsPrimitives";
import { SettingsShellContext, type SettingsShell } from "@/components/settings/settings-shell";
import { VaultPage } from "@/components/settings/pages/DataPages";
import { glassPopupFrameStyle } from "@/lib/glass-popup";
import { useStoreDispatch } from "@/state/store-select";
import type { AppSettingsSection } from "@/state/store";
import { AccountSection } from "./AccountSection";
import { ConnectedToolsSection } from "./ConnectedToolsSection";
import { SettingsBesideRail } from "./SettingsBesideRail";
import { chooseSimpleSection, SIMPLE_SECTIONS, simpleSectionFor, useChosenSimpleSection, type SimpleSection } from "./simple-sections";
import { UsageSection } from "./UsageSection";
import { navigate } from "../../routing/navigate";
import { useGrowth99Skin } from "../team-apps-usage/Growth99Robot";

const ICONS: Record<SimpleSection, ReactNode> = {
  account: <UserRound size={17} aria-hidden="true" />,
  tools: <Plug size={17} aria-hidden="true" />,
  usage: <BarChart3 size={17} aria-hidden="true" />,
  logins: <KeyRound size={17} aria-hidden="true" />,
};

const UPSTREAM: Partial<Record<SimpleSection, AppSettingsSection>> = { account: "account", usage: "usage", logins: "vault" };

const FOCUSABLE = 'button:not([disabled]), a[href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), summary, [tabindex]:not([tabindex="-1"])';

/** Simple mode under the Growth99 skins (Midnight, Daylight); other skins keep upstream's Settings. */
export function useGrowth99SimpleSettings(advanced: boolean): boolean {
  const skin = useGrowth99Skin();
  return skin && !advanced;
}

export function Growth99SimpleSettings({ section, narrow, shell, onClose, onAdvanced }: {
  section: AppSettingsSection;
  narrow: boolean;
  shell: SettingsShell;
  onClose(): void;
  onAdvanced(on: boolean): void;
}) {
  const dispatch = useStoreDispatch();
  const chosen = useChosenSimpleSection();
  const requested = simpleSectionFor(section);
  const current: SimpleSection | "advanced" = chosen ?? requested ?? "advanced";
  const [list, setList] = useState(narrow && section === "overview" && !chosen);
  const dialogRef = useRef<HTMLDivElement>(null);

  const seen = useRef(section);
  useEffect(() => { if (seen.current !== section) { seen.current = section; chooseSimpleSection(null); } }, [section]);
  useEffect(() => () => chooseSimpleSection(null), []);
  useEffect(() => {
    const dialog = dialogRef.current;
    const before = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    dialog?.focus({ preventScroll: true });
    const onKey = (event: KeyboardEvent) => {
      if (!dialog || event.defaultPrevented) return;
      if ([...document.querySelectorAll('[role="alertdialog"], [role="dialog"]')].some((other) => other !== dialog && !dialog.contains(other) && other.getClientRects().length)) return;
      if (event.key === "Escape") { event.preventDefault(); onClose(); return; }
      if (event.key !== "Tab") return;
      const focusable = [...dialog.querySelectorAll<HTMLElement>(FOCUSABLE)].filter((element) => element.checkVisibility());
      const first = focusable[0], last = focusable[focusable.length - 1];
      if (!first || !last) return;
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
    };
    window.addEventListener("keydown", onKey);
    return () => { window.removeEventListener("keydown", onKey); before?.focus(); };
  }, [onClose]);

  const open = (next: SimpleSection) => {
    setList(false);
    const upstream = UPSTREAM[next];
    if (upstream && upstream !== section) dispatch({ type: "toggleAppSettings", open: true, section: upstream });
    chooseSimpleSection(next);
  };
  const label = current === "advanced" ? "Advanced settings" : SIMPLE_SECTIONS.find((one) => one.id === current)!.label;
  const showList = narrow && list;

  return (
    <SettingsLook.Provider value={true}>
      <SettingsShellContext.Provider value={shell}>
        <div className="glass-popup-frame" data-settings-sheet="" data-settings-look="simple" data-g99-simple-settings="" style={glassPopupFrameStyle()}
          onMouseDown={(event) => event.target === event.currentTarget && onClose()}>
          <div aria-hidden="true" className="glass-scrim pointer-events-none absolute inset-0" />
          <div ref={dialogRef} role="dialog" data-look="settings" aria-modal="true" aria-labelledby="g99-settings-title" tabIndex={-1} style={{ outline: "none" }}
            data-settings-page-open={UPSTREAM[current as SimpleSection] ?? current}
            className="glass-surface glass-popup animate-pop-in relative flex flex-col overflow-hidden text-ink">
            <span id="g99-settings-title" className="sr-only">Settings</span>
            <SettingsBesideRail />
            {narrow && (
              <div className="g99-simple-topbar">
                {showList ? <h2>Settings</h2> : (
                  <><button type="button" className="g99-simple-back" onClick={() => setList(true)}><ChevronLeft size={16} aria-hidden="true" />Settings</button><h2 className="g99-simple-topbar-title">{label}</h2></>
                )}
                <button type="button" className="g99-simple-close" onClick={onClose} aria-label="Close settings"><X size={16} aria-hidden="true" /></button>
              </div>
            )}
            <div className="flex min-h-0 flex-1">
              {(!narrow || showList) && (
                <nav aria-label="Settings" data-g99-simple-nav="" className={narrow ? "g99-simple-nav g99-simple-nav-narrow" : "g99-simple-nav"}>
                  {!narrow && <h2 className="g99-simple-nav-title">Settings</h2>}
                  <div className="g99-simple-nav-list">
                    {SIMPLE_SECTIONS.map((item) => (
                      <button key={item.id} type="button" data-g99-section={item.id} aria-current={!narrow && current === item.id ? "page" : undefined} onClick={() => open(item.id)}>
                        {ICONS[item.id]}
                        <span><span>{item.label}</span>{narrow && <>{" "}<span className="g99-simple-hint">{item.hint}</span></>}</span>
                        {narrow && <ChevronRight size={14} aria-hidden="true" />}
                      </button>
                    ))}
                    <button type="button" data-g99-section="my-apps" onClick={() => navigate({ place: "my-apps" })}>
                      <LayoutGrid size={17} aria-hidden="true" />
                      <span><span>My apps</span>{narrow && <>{" "}<span className="g99-simple-hint">Sites and apps your bots built</span></>}</span>
                      {narrow && <ChevronRight size={14} aria-hidden="true" />}
                    </button>
                  </div>
                  <div data-settings-block="advanced-mode" className="g99-simple-advanced">
                    <span id="g99-advanced-mode"><span>Advanced mode</span>{" "}<span className="g99-simple-hint">AI models and accounts, devices, import and export, features</span></span>
                    <Switch checked={false} aria-labelledby="g99-advanced-mode" data-settings-advanced-switch="" onClick={() => onAdvanced(true)} />
                  </div>
                </nav>
              )}
              {(!narrow || !showList) && (
                <div className="relative flex min-h-0 min-w-0 flex-1 flex-col">
                  {!narrow && <button type="button" className="g99-simple-close g99-simple-close-wide" onClick={onClose} aria-label="Close settings"><X size={16} aria-hidden="true" /></button>}
                  <div data-settings-scroll="" data-settings-content="" className="settings-scroll min-h-0 flex-1 overflow-y-auto">
                    <div className="g99-simple-page">
                      <header data-settings-header="" className="g99-simple-header"><h2 id="settings-page-title">{label}</h2></header>
                      <div data-settings-page-body={current} className="flex flex-col gap-6">
                        {current === "account" && <AccountSection />}
                        {current === "tools" && <ConnectedToolsSection onOpenCatalog={() => { onClose(); dispatch({ type: "togglePlugins", open: true }); }} />}
                        {current === "usage" && <UsageSection />}
                        {current === "logins" && <>
                          <VaultPage />
                          <p className="g99-simple-intro">Bots use these to sign in to sites and services. Values are never shown here. &ldquo;Saved from a chat&rdquo; means a bot asked for it in a chat and you typed it into the bot&rsquo;s secure box.</p>
                        </>}
                        {current === "advanced" && <NeedsAdvanced onAdvanced={() => onAdvanced(true)} onBack={() => open("account")} />}
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </SettingsShellContext.Provider>
    </SettingsLook.Provider>
  );
}

function NeedsAdvanced({ onAdvanced, onBack }: { onAdvanced(): void; onBack(): void }) {
  return (
    <section className="settings-card g99-simple-empty" aria-label="Advanced setting">
      <p>This setting is part of Advanced mode: AI models and accounts, devices, import and export, and features.</p>
      <div className="g99-simple-actions">
        <button type="button" className="ui-button ui-button-primary" onClick={onAdvanced}>Turn on Advanced mode</button>
        <button type="button" className="ui-button" onClick={onBack}>Back to Account</button>
      </div>
    </section>
  );
}
