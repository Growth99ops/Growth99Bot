// Growth99 customization: the chat's model menu as Version 6 draws it (V6ModelPicker): the connected AI providers as
// tabs on the left, each with how much it has left, and the chosen provider's models as radio rows on the right, with
// a one-line note and tag per model, the bot's own model to go back to, and Reasoning as a segmented control. It takes
// upstream SimpleModelMenu's exact input and actions, so every pick, sign-in and setting goes through upstream's code;
// on phones and other skins upstream's menu shows unchanged.
import { useState, type ReactNode } from "react";
import { EyeOff, Loader2, Plus, RefreshCw, Search, X } from "lucide-react";

import { BotAvatar } from "@/components/Avatar";
import { FavoriteStar } from "@/components/FavoriteStar";
import { HideModelButton } from "@/components/HideModelButton";
import { effortLabel } from "@/components/ModelPicker";
import { InstanceProviderMark } from "@/components/ProviderIcons";
import type { SimpleModelListProps } from "@/components/SimpleModelMenu";
import { t } from "@/lib/i18n";
import { useEngineLimits, type EngineLimit } from "@/lib/limit-resets";
import { modelOptionLabel } from "@/lib/model-label";
import type { MenuGroup, MenuModelRow } from "@/lib/simple-model-menu";
import { SIDEBAR_INLINE } from "@/lib/use-media-query";
import type { InstanceInfo } from "@/state/store";
import { useStoreSelector } from "@/state/store-select";
import { poolEntryWords } from "../pool/AccountPool";
import { useAccountPool } from "../pool/pool-settings";
import { modelNote } from "./model-catalog";

const WIDTH = 700;
const GROWTH99_SKINS = new Set(["midnight", "daylight"]);

function growth99Desktop(): boolean {
  if (typeof document === "undefined" || typeof window === "undefined") return false;
  return GROWTH99_SKINS.has(document.documentElement.dataset.skin ?? "") && window.matchMedia?.(SIDEBAR_INLINE).matches === true;
}

/** The menu's width for upstream's placement: Version 6's two panes on the Growth99 skins at desktop width. */
export function v6PickerWidth(simpleWidth: number): number {
  return growth99Desktop() ? Math.min(WIDTH, window.innerWidth - 16) : simpleWidth;
}

type Tone = "ready" | "near" | "out" | "setup";

function providerState(group: MenuGroup, limit: EngineLimit | undefined): { tone: Tone; line: string } {
  if (group.body.kind === "signIn") return { tone: "setup", line: t("model.simple.signIn") };
  if (group.body.kind === "setUp") return { tone: "setup", line: t("model.simple.setUp") };
  if (group.body.kind === "policy") return { tone: "setup", line: t("model.simple.unavailable") };
  if (group.body.kind === "empty") return { tone: "ready", line: group.body.loading ? "Looking for models…" : "No models yet" };
  if (limit?.blocked) return { tone: "out", line: "At its usage limit" };
  if (limit && limit.usedPercent !== null) {
    const left = Math.max(0, 100 - Math.round(limit.usedPercent));
    return { tone: left <= 5 ? "out" : left <= 25 ? "near" : "ready", line: `${left}% left` };
  }
  return { tone: "ready", line: group.note ?? group.account ?? "Ready" };
}

function ModelRow({ instance, row, onPick }: { instance: InstanceInfo; row: MenuModelRow; onPick: SimpleModelListProps["onPick"] }) {
  const name = modelOptionLabel(row.option);
  const note = modelNote(row.option.id, name);
  const reason = row.blocked ? t(row.option.needsCliUpdate ? "chat.claudeUpdate.offer" : "model.orgBlocked") : undefined;
  const line = reason ?? row.route ?? row.detail ?? note?.about;
  return (
    <div className="g99-mp-model group/model">
      <button type="button" role="radio" aria-checked={row.current} aria-disabled={row.blocked || undefined} disabled={row.blocked}
        data-menu-row tabIndex={-1} className="g99-mp-row" data-current={row.current || undefined}
        title={[name, row.option.provider, line].filter(Boolean).join(" · ")}
        onClick={() => onPick(instance, row.model ?? row.option.id, row.variant)}>
        <span className="g99-mp-radio" aria-hidden="true" />
        <span className="g99-mp-text">
          <span className="g99-mp-name">{row.label}{note?.tag && <span className="g99-mp-tag">{note.tag}</span>}</span>
          {line && <span className="g99-mp-sub">{line}</span>}
        </span>
      </button>
      <FavoriteStar instanceId={instance.instanceId} model={row.option.id} name={name} />
      <HideModelButton instanceId={instance.instanceId} model={row.option.nativeModel ?? row.option.id} name={name} current={row.current} />
    </div>
  );
}

function Models({ group, props }: { group: MenuGroup; props: SimpleModelListProps }) {
  const { instance, body } = group;
  if (body.kind === "policy") return <p className="g99-mp-note">{t("policy.managedBy", { organization: body.organization })}</p>;
  if (body.kind === "setUp" || body.kind === "signIn") {
    return (
      <button type="button" data-menu-row tabIndex={-1} className="g99-mp-action" onClick={(event) => props.onSetUp(instance, event.detail === 0)}>
        {body.kind === "setUp" ? t("model.simple.setUp") : t("model.simple.signIn")}
      </button>
    );
  }
  if (body.kind === "empty") {
    if (body.loading) return <p role="status" className="g99-mp-note"><Loader2 size={14} className="g99-mp-spin" aria-hidden="true" />{t("model.loadingModels", { name: group.provider })}</p>;
    return (
      <>
        <p className="g99-mp-note">{t("model.simple.noModels")}</p>
        <button type="button" data-menu-row tabIndex={-1} className="g99-mp-action" disabled={props.menu.busy} onClick={() => props.onCheckAgain(instance)}>
          <RefreshCw size={14} aria-hidden="true" />{t("common.checkAgain")}
        </button>
      </>
    );
  }
  return (
    <>
      {body.rows.map((row) => <ModelRow key={`${row.option.id}\n${row.variant ?? ""}`} instance={instance} row={row} onPick={props.onPick} />)}
      {body.probing && <p role="status" className="g99-mp-note"><Loader2 size={14} className="g99-mp-spin" aria-hidden="true" />{t("model.lookingLocal")}</p>}
      {body.signInForOwn && (
        <button type="button" data-menu-row tabIndex={-1} className="g99-mp-action" onClick={(event) => props.onSetUp(instance, event.detail === 0)}>
          {t("model.simple.signInForOwn", { name: group.provider })}
        </button>
      )}
      {body.toggle && (
        <button type="button" data-menu-row tabIndex={-1} className="g99-mp-action" aria-expanded={body.toggle === "less"} onClick={() => props.onToggle(instance)}>
          {body.toggle === "less" ? t("model.showSuggested") : t("model.showAll", { count: body.total })}
        </button>
      )}
    </>
  );
}

/** The provider's models hidden on this device, folded under their count; each row's eye brings one back. */
function HiddenModels({ hidden, onPick }: { hidden: SimpleModelListProps["menu"]["hidden"]; onPick: SimpleModelListProps["onPick"] }) {
  const [shown, setShown] = useState(false);
  if (!hidden.length) return null;
  return (
    <>
      <button type="button" data-menu-row tabIndex={-1} className="g99-mp-action" aria-expanded={shown} onClick={() => setShown((open) => !open)}>
        <EyeOff size={14} aria-hidden="true" />{t("model.hidden", { count: hidden.length })}
      </button>
      {shown && hidden.map(({ instance, row }) => <ModelRow key={row.option.id} instance={instance} row={row} onPick={onPick} />)}
    </>
  );
}

function Reasoning({ thinking }: { thinking: NonNullable<SimpleModelListProps["thinking"]> }) {
  if ("variants" in thinking) {
    return (
      <div className="g99-mp-reasoning">
        <span className="g99-mp-text">
          <span className="g99-mp-name">{t("model.simple.reasoning")}</span>
          {thinking.hint && <span className="g99-mp-sub">{thinking.hint}</span>}
        </span>
        <div role="group" aria-label="Reasoning effort" className="g99-mp-seg" data-wrap="">
          <button type="button" aria-pressed={thinking.current === undefined} title={t("model.variant.clearHint")} onClick={thinking.onReset}>{t("model.variant.session")}</button>
          {thinking.variants.map((option) => (
            <button key={option.id} type="button" aria-pressed={thinking.current === option.id} title={t("model.variant.use", { variant: option.label })}
              onClick={() => thinking.onPick(option.id)}>{option.label}</button>
          ))}
        </div>
      </div>
    );
  }
  const auto = thinking.current === undefined;
  const hint = auto ? t("model.simple.thinkingAuto") : t(`model.simple.effortHint.${thinking.current!}`);
  return (
    <div className="g99-mp-reasoning">
      <span className="g99-mp-text">
        <span className="g99-mp-name">{t("model.simple.reasoning")}</span>
        <span className="g99-mp-sub">{hint}</span>
      </span>
      <div role="group" aria-label="Reasoning effort" className="g99-mp-seg">
        <button type="button" aria-pressed={auto} title={t("model.simple.thinkingDefault")} onClick={thinking.onReset}>{t("model.simple.auto")}</button>
        {thinking.levels.map((level) => (
          <button key={level} type="button" aria-pressed={thinking.current === level} title={t("model.simple.thinkingLevel", { level: effortLabel(level) })}
            onClick={() => thinking.onPick(level)}>{effortLabel(level)}</button>
        ))}
      </div>
    </div>
  );
}

const FAVORITES = "favorites";

function Panes(props: SimpleModelListProps) {
  const { menu, query, bot, botModel } = props;
  const limits = useEngineLimits();
  const pool = useAccountPool();
  const instances = useStoreSelector((state) => state.instances);
  const currentGroup = menu.groups.find((group) => group.body.kind === "models" && group.body.rows.some((row) => row.current));
  const [picked, setPicked] = useState<string | null>(null);
  const tabs: Array<{ id: string; label: ReactNode; heading?: string; how?: string; mark: ReactNode; tone: Tone; line: string; group?: MenuGroup }> = [];
  if (menu.favorites.length) tabs.push({ id: FAVORITES, label: t("model.favorites"), mark: null, tone: "ready", line: `${menu.favorites.length} starred` });
  for (const group of menu.groups) {
    const state = providerState(group, limits.find((limit) => limit.engine === group.instance.instanceId));
    const shared = poolEntryWords(group, menu.groups, instances, pool);
    tabs.push({
      id: group.instance.instanceId, label: shared?.label ?? group.label, heading: shared?.heading, how: shared?.how,
      mark: <InstanceProviderMark instance={group.instance} size={16} subtle />, group,
      tone: state.tone, line: shared && state.tone === "ready" ? shared.line : state.line,
    });
  }
  const selected = tabs.find((tab) => tab.id === picked) ?? tabs.find((tab) => tab.id === currentGroup?.instance.instanceId) ?? tabs[0];
  const current = menu.current;
  return (
    <div data-g99-model-panes="" data-simple-model-menu className="g99-mp">
      <div role="tablist" aria-label="AI providers" aria-orientation="vertical" className="g99-mp-providers">
        <div className="g99-mp-heading">Connected</div>
        {tabs.map((tab) => (
          <button key={tab.id} type="button" role="tab" aria-selected={tab === selected} data-tone={tab.tone} tabIndex={-1} data-menu-row
            data-simple-provider={tab.group?.instance.instanceId} className="g99-mp-provider" onClick={() => setPicked(tab.id)}>
            <span className="g99-mp-dot" aria-hidden="true" />
            <span className="g99-mp-text">
              <span className="g99-mp-name">{tab.mark}<span className="g99-mp-label">{tab.label}</span></span>
              <span className="g99-mp-sub">{tab.line}</span>
            </span>
          </button>
        ))}
        {menu.empty === "loading" && <p role="status" className="g99-mp-note">{t("model.simple.lookingModels")}</p>}
        {menu.empty === "none" && <p className="g99-mp-note">{t("model.noProviders")}</p>}
        <span className="g99-mp-grow" />
        {props.onManage && (
          <button type="button" data-menu-row tabIndex={-1} className="g99-mp-add" onClick={props.onManage}>
            <Plus size={15} aria-hidden="true" />Add a provider
          </button>
        )}
      </div>
      <div className="g99-mp-main">
        <div className="g99-mp-search">
          <label>
            <Search size={16} aria-hidden="true" />
            <input data-menu-search type="search" value={query} placeholder={t("model.search")} aria-label={t("model.search")}
              onChange={(event) => props.onQuery(event.target.value)} />
            {query && <button type="button" aria-label={t("model.simple.clearSearch")} onClick={() => props.onQuery("")}><X size={14} aria-hidden="true" /></button>}
          </label>
          {menu.results !== null && <span role="status" className="sr-only">{t("model.results", { count: menu.results })}</span>}
        </div>
        <div className="g99-mp-list">
          {menu.follow && (
            <div className="g99-mp-follow">
              <span className="g99-mp-face" aria-hidden="true"><BotAvatar bot={bot as Parameters<typeof BotAvatar>[0]["bot"]} size={20} animated={false} label="" /></span>
              <span className="g99-mp-text">
                <span className="g99-mp-name">{`Use ${bot.name}’s own model`}</span>
                <span className="g99-mp-sub">{`${botModel.label}. Set in its profile`}</span>
              </span>
              <button type="button" data-menu-row data-follow-bot-model tabIndex={-1} className="g99-mp-link" title={botModel.title} onClick={props.onFollowBot}>Reset</button>
            </div>
          )}
          {current && (
            <button type="button" role="radio" aria-checked="true" data-menu-row data-current-model data-current={current.warning ? undefined : true}
              className={current.warning ? "g99-mp-row g99-mp-warning" : "g99-mp-row"} title={current.title}
              onClick={(event) => {
                const setUp = current.warning && current.instance && !current.instance.policy && !current.blocked ? current.instance : undefined;
                if (setUp) props.onSetUp(setUp, event.detail === 0);
                else props.onPickCurrent();
              }}>
              <span className="g99-mp-radio" aria-hidden="true" />
              <span className="g99-mp-text">
                <span className="g99-mp-name">{current.label}</span>
                {current.meta && <span className="g99-mp-sub">{current.meta}</span>}
              </span>
              {current.pending && <Loader2 size={14} className="g99-mp-spin" aria-hidden="true" />}
            </button>
          )}
          {selected && <div className="g99-mp-heading">{selected.heading ?? selected.label}</div>}
          {selected?.how && <p data-g99-pool-entry="" className="g99-mp-note">{selected.how}</p>}
          {selected?.group?.note && <p data-g99-provider-note="" className="g99-mp-note">{selected.group.note}</p>}
          {selected?.id === FAVORITES
            ? menu.favorites.map(({ instance, row }) => <ModelRow key={`${instance.instanceId}\n${row.option.id}`} instance={instance} row={row} onPick={props.onPick} />)
            : selected?.group && <Models group={selected.group} props={props} />}
          {selected?.group && <HiddenModels key={selected.id} hidden={menu.hidden.filter(({ instance }) => instance === selected.group?.instance)} onPick={props.onPick} />}
          {menu.results === 0 && <p className="g99-mp-note">{t("model.noMatch", { query: menu.query })}</p>}
        </div>
        {props.thinking && <Reasoning thinking={props.thinking} />}
        {props.onResetVariant && (
          <button type="button" data-menu-row className="g99-mp-action g99-mp-variant" onClick={props.onResetVariant}>{t("model.variant.session")}</button>
        )}
        {props.onManage && (
          <div className="g99-mp-foot">
            <span className="g99-mp-grow" />
            <button type="button" data-menu-row tabIndex={-1} className="g99-mp-link" onClick={props.onManage}>Manage providers</button>
          </div>
        )}
      </div>
    </div>
  );
}

/** Version 6's two panes on the Growth99 skins at desktop width, read when upstream's SimpleModelMenu renders (it is
 * re-rendered as the menu opens); null elsewhere, where upstream's menu shows. Not a hook: upstream calls the menu as a
 * plain function in its tests. */
export function v6ModelMenu(props: SimpleModelListProps): ReactNode {
  return growth99Desktop() ? <Panes {...props} /> : null;
}
