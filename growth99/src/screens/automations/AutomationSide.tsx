// Growth99 customization: the V6 card of one automation, beside the list or the calendar. Its bot, what needs the
// person and the fix, Run now, Edit and Pause; its schedule, next run, model and where it reports; its last runs as a
// strip with how long each took; what it does; the chat with its bot. A webhook keeps upstream's address, calls and
// secret; an app event keeps upstream's events; Delete stays. Upstream's own panel stays mounted (hidden) beside it, so
// it still marks the failures shown here as seen.
import { useEffect, useState } from "react";

import { AppEventsSection } from "@/components/automations/AppEventsSection";
import type { AutomationActions } from "@/components/automations/app-actions";
import { automationStatus, automationSentence, capital, lastReceived, lastWhen, webhookCalls, type Automation } from "@/lib/automations";
import { copyText } from "@/lib/copy-text";
import { t } from "@/lib/i18n";
import { useMinuteTick } from "@/lib/minute-tick";
import { modelName } from "@/lib/simple-model-menu";
import { loadWebhookCredentials, webhookCredentialStore } from "@/lib/webhook-credentials";
import type { WebhookCredential } from "@/lib/webhooks";
import { useBotsApartFromTurns } from "@/state/apart-from-turns";
import { api } from "@/state/store";
import { sameFields, useStoreDispatch, useStoreSelector } from "@/state/store-select";
import { durationText, needsYouSentence, nextRunText, runStrip, runText, runWhen, settledRuns, whenText } from "./automation-row-model";
import { Icon } from "./icons";
import { MenuSelect } from "./MenuSelect";
import { BotPlate, useFixAction } from "./parts";
import { RunStrip } from "./RunStrip";

const RUNS_SHOWN = 4;
const BOTS_MODEL = "__bot__";

const PILL: Record<ReturnType<typeof automationStatus>["state"], { tone: string; text: string }> = {
  "needs-you": { tone: "warning", text: "Needs you" },
  working: { tone: "accent", text: "Running fine" },
  paused: { tone: "neutral", text: "Paused" },
  done: { tone: "neutral", text: "Finished" },
};

export function AutomationSide({ automation, actions, onClose, onEdit }: {
  automation: Automation;
  actions: AutomationActions;
  onClose: () => void;
  onEdit: () => void;
}) {
  useMinuteTick();
  const state = useStoreSelector((s) => ({ routines: s.routines, instances: s.instances }), sameFields);
  const dispatch = useStoreDispatch();
  const bots = useBotsApartFromTurns();
  const [allRuns, setAllRuns] = useState(false);
  const bot = bots.find((candidate) => candidate.id === automation.botId);
  const botName = bot?.name ?? t("routines.unavailableBot");
  const status = automationStatus(automation);
  const fix = useFixAction(automation, status, actions, onEdit);
  const title = automation.name.trim() || automationSentence(automation, botName);
  const pill = PILL[status.state];
  const sentence = status.state === "needs-you" ? needsYouSentence(automation, status)
    : status.state === "done" ? t("automations.reason.done") : "";
  const routine = automation.kind === "schedule" ? state.routines.find((candidate) => candidate.id === automation.id) : undefined;
  const runs = settledRuns(automation);
  const shownRuns = allRuns ? runs : runs.slice(0, RUNS_SHOWN);
  const strip = runStrip(automation);
  const busy = Boolean(actions.busy);
  const remove = () => void actions.remove(automation, t("automations.deleteConfirm", { sentence: automationSentence(automation, botName) })).then((gone) => { if (gone) onClose(); });

  const primary = fix ? { label: fix.label, run: fix.run }
    : { label: actions.busy === `run:${automation.id}` ? t("automations.starting") : "Run now", run: () => void actions.runNow(automation) };
  const secondEdit = fix?.fix !== "edit";

  const instanceOf = (id: string | undefined) => state.instances?.find((instance) => instance.instanceId === id);
  const botModel = bot?.modelSelection ? modelName(instanceOf(bot.modelSelection.instanceId), bot.modelSelection.model, bot.modelSelection.variant) : "";
  const ownModel = routine?.modelSelection ? modelName(instanceOf(routine.modelSelection.instanceId), routine.modelSelection.model, routine.modelSelection.variant) : "";
  const modelInstance = instanceOf(routine?.modelSelection?.instanceId ?? bot?.modelSelection?.instanceId);
  const modelOptions = [
    { value: BOTS_MODEL, label: botModel ? `${botName}’s model (${botModel})` : `${botName}’s model` },
    ...(modelInstance?.models.options ?? []).filter((option) => !option.orgBlocked).map((option) => ({ value: option.id, label: modelName(modelInstance, option.id) })),
  ];
  const setModel = async (value: string) => {
    if (!routine) return;
    const selection = value === BOTS_MODEL || !modelInstance ? null : { instanceId: modelInstance.instanceId, model: value };
    try {
      const response = await api(`/api/routines/${routine.id}`, { method: "PATCH", body: JSON.stringify({ modelSelection: selection }) });
      dispatch({ type: "routinePatched", routine: response.routine });
    } catch (failure) {
      actions.setError(failure instanceof Error ? failure.message : String(failure));
    }
  };
  const tellsYou = routine?.deliver === "brief" ? "In your brief" : `In the chat with ${botName}`;

  return (
    <aside className="g99-auto-side" aria-label={title} data-g99-automation-side="" data-state={status.state}>
      <div className="g99-auto-side-head">
        <BotPlate bot={bot} size="head" ring={status.state === "needs-you"} />
        <div className="g99-auto-side-titles">
          <h2>{title}</h2>
          <div>Run by {botName}</div>
        </div>
        <button type="button" className="g99-auto-icon" data-size="32" aria-label="Close" title="Close" onClick={onClose}><Icon name="close" size={19} /></button>
      </div>
      <div className="g99-auto-side-body">
        <div className="g99-auto-side-status">
          <span className="g99-auto-pill" data-tone={pill.tone}><span aria-hidden="true" className="g99-auto-dot" data-tone={pill.tone} />{pill.text}</span>
          {sentence && <p>{sentence}</p>}
          {!!automation.noStartStreak && <p className="g99-auto-side-warn">{`Its computer didn’t start the last ${automation.noStartStreak} times, so its runs are spaced out for now.`}</p>}
          {automation.useLentComputer && <p className="g99-auto-side-note">{t("routines.lentComputer.card")}</p>}
          {automation.readsAndDrafts && <p className="g99-auto-side-note">{t("automations.readsAndDrafts")}</p>}
        </div>
        <div className="g99-auto-side-actions">
          <button type="button" className="g99-auto-btn" data-variant="primary" disabled={busy} onClick={primary.run}>
            <Icon name={fix?.fix === "edit" ? "edit" : "rerun"} size={16} />{primary.label}
          </button>
          {secondEdit
            ? <button type="button" className="g99-auto-btn" onClick={onEdit}><Icon name="edit" size={16} />Edit</button>
            : <button type="button" className="g99-auto-btn" disabled={busy} onClick={() => void actions.runNow(automation)}><Icon name="rerun" size={16} />Run now</button>}
          {status.state !== "done" && (
            <button type="button" className="g99-auto-btn" disabled={busy} onClick={() => void actions.toggle(automation)}>
              <Icon name={automation.enabled ? "pause" : "play"} size={16} />{automation.enabled ? "Pause" : "Resume"}
            </button>
          )}
          {fix?.waiting && (
            <button type="button" className="g99-auto-btn" data-automation-cancel-run="" disabled={busy} onClick={() => void actions.cancelRun(automation, fix.waiting!)}>{t("routines.drawer.cancelRun")}</button>
          )}
        </div>
        {actions.error && <p role="alert" className="g99-auto-side-error">{actions.error}</p>}
        <dl className="g99-auto-side-facts">
          <div><dt>{automation.kind === "schedule" ? "Schedule" : "Starts"}</dt><dd>{whenText(automation)}</dd></div>
          <div><dt>Next run</dt><dd>{nextRunText(automation, status)}</dd></div>
          {routine && (
            <div>
              <dt>Model</dt>
              <dd>
                <span title={ownModel ? undefined : `Follows ${botName}’s model`}>{ownModel || botModel || "The bot’s model"}</span>
                {modelOptions.length > 1 && (
                  <MenuSelect className="g99-menu-select g99-auto-side-model" label={`Model for ${title}`} value={routine.modelSelection?.model ?? BOTS_MODEL} options={modelOptions} onChange={(value) => void setModel(value)}
                    trigger={<span className="g99-auto-side-change">Change</span>} />
                )}
              </dd>
            </div>
          )}
          <div><dt>Tells you</dt><dd>{tellsYou}</dd></div>
        </dl>
        {automation.kind === "webhook" && <WebhookAddress automation={automation} actions={actions} />}
        {automation.appTrigger && <div className="g99-auto-side-upstream"><AppEventsSection trigger={automation.appTrigger} /></div>}
        <div className="g99-auto-side-runs">
          {strip ? (
            <>
              <div className="g99-auto-side-runs-head"><span>{strip.title}</span><span>{strip.summary}</span></div>
              <RunStrip strip={strip} />
            </>
          ) : <div className="g99-auto-side-runs-head"><span>Runs</span><span>{t("automations.panel.noRuns")}</span></div>}
          {shownRuns.length > 0 && (
            <ul className="g99-auto-side-run-list">
              {shownRuns.map((run) => {
                const failed = run.status === "failed" || run.status === "missed";
                const tone = failed ? "danger" : run.status === "completed" ? "accent" : "neutral";
                const at = run.startedAt ?? run.scheduledFor ?? run.createdAt;
                return (
                  <li key={run.id}>
                    <button type="button" disabled={!run.threadId} title={run.threadId ? t("automations.panel.open") : undefined} onClick={() => actions.openRun(automation, run)}>
                      <span aria-hidden="true" className="g99-auto-dot" data-tone={tone} />
                      <span className="g99-auto-side-run-when">{runWhen(at)}</span>
                      <span className="g99-auto-side-run-text">{runText(run)}</span>
                      <span className="g99-auto-side-run-took">{durationText(run)}</span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
          {runs.length > RUNS_SHOWN && (
            <button type="button" className="g99-auto-link" onClick={() => setAllRuns((open) => !open)}>{allRuns ? "Show fewer runs" : "See all runs"}</button>
          )}
        </div>
        {automation.instructions.trim() && (
          <div className="g99-auto-side-does">
            <div>What it does</div>
            <p>{automation.instructions.trim()}</p>
          </div>
        )}
        <div className="g99-auto-side-foot">
          {bot && <button type="button" className="g99-auto-link" onClick={() => dispatch({ type: "select", id: bot.id })}><Icon name="chat" size={15} />Open the chat with {botName}</button>}
          <button type="button" className="g99-auto-link" data-tone="danger" disabled={busy} onClick={remove}><Icon name="trash" size={15} />{t("automations.delete")}</button>
        </div>
      </div>
    </aside>
  );
}

/** The address and secret this browser keeps for a webhook, once decrypted; `reload` reads them again after a change. */
function useWebhookCredential(webhookId: string): { credential: WebhookCredential | undefined; reload(): void } {
  const [version, setVersion] = useState(0);
  const [loaded, setLoaded] = useState<{ id: string; value: WebhookCredential | undefined } | null>(null);
  useEffect(() => {
    let active = true;
    void loadWebhookCredentials(webhookCredentialStore()).then((kept) => { if (active) setLoaded({ id: webhookId, value: kept[webhookId] }); });
    return () => { active = false; };
  }, [webhookId, version]);
  return { credential: loaded?.id === webhookId ? loaded.value : undefined, reload: () => setVersion((read) => read + 1) };
}

/** Upstream's address section for a webhook: copy the address, recent calls, the secret on Show, replace the address. */
function WebhookAddress({ automation, actions }: { automation: Automation; actions: AutomationActions }) {
  const state = useStoreSelector((s) => ({ webhooks: s.webhooks, webhookAttempts: s.webhookAttempts, webhookIngress: s.webhookIngress, config: s.config }), sameFields);
  const [secretShown, setSecretShown] = useState(false);
  const [secretCopied, setSecretCopied] = useState(false);
  const [openCall, setOpenCall] = useState<string | null>(null);
  const { credential, reload } = useWebhookCredential(automation.id);
  const webhook = state.webhooks.find((candidate) => candidate.id === automation.id);
  if (!webhook) return null;
  const copyAddress = (replace = false) => void actions.copyAddress(webhook.id, replace).then(reload);
  const receiving = state.webhookIngress?.available !== false;
  const calls = webhookCalls(webhook.id, state.webhookAttempts);
  const received = lastReceived(webhook, state.webhookAttempts);
  const copySecret = async (secret: string) => {
    if (await copyText(secret) !== "copied") { actions.setError(t("automations.address.copyFailed")); return; }
    setSecretCopied(true);
    setTimeout(() => setSecretCopied(false), 1_800);
  };
  return (
    <section className="g99-auto-side-address" aria-label={t("automations.address.title")}>
      <div className="g99-auto-side-address-head">
        <span>{t("automations.address.title")}</span>
        <button type="button" className="g99-auto-btn" data-size="sm" disabled={Boolean(actions.busy) || !receiving} onClick={() => copyAddress()}>
          <Icon name={actions.copied === webhook.id ? "check" : "copy"} size={15} />
          {actions.copied === webhook.id ? t("automations.address.copied") : t("automations.address.copy")}
        </button>
      </div>
      {(!receiving || !state.config?.cloudHome) && <p className="g99-auto-side-note">{receiving ? t("automations.address.keepOpen") : t("automations.address.unavailable")}</p>}
      <details className="g99-auto-side-details">
        <summary>{t("automations.more")}</summary>
        {received && (
          <div aria-label={t("automations.received.title")}>
            <p className="g99-auto-side-strong">{t("automations.received.title")} · {lastWhen(received.at)}</p>
            <p>{t("automations.received.help")}</p>
            <pre>{received.preview.slice(0, 1_000)}</pre>
          </div>
        )}
        <p className="g99-auto-side-strong">{t("automations.calls.title")}</p>
        {calls.length === 0 ? <p>{t("automations.calls.none")}</p> : (
          <ul className="g99-auto-side-calls">{calls.map((call) => (
            <li key={call.id} data-call={call.ok ? "ok" : "refused"}>
              <button type="button" aria-expanded={openCall === call.id} onClick={() => setOpenCall((current) => (current === call.id ? null : call.id))}>
                <span>{capital(lastWhen(call.at))}</span>
                <span className="g99-auto-dot" aria-hidden="true" data-tone={call.ok ? "accent" : "danger"} />
                <span className="g99-auto-side-run-text">{call.reason}</span>
              </button>
              {openCall === call.id && <pre>{call.preview || t("automations.calls.empty")}</pre>}
            </li>
          ))}</ul>
        )}
        <p className="g99-auto-side-strong">{t("automations.address.showSecret")}</p>
        {credential ? (
          <div className="g99-auto-side-secret" data-secret={secretShown ? "shown" : "masked"}>
            <code>{t("automations.address.secret", { secret: secretShown ? credential.secret : "••••••••" })}</code>
            <button type="button" className="g99-auto-link" aria-label={t(secretShown ? "automations.address.hideSecretLabel" : "automations.address.showSecretLabel")} onClick={() => setSecretShown((shown) => !shown)}>{t(secretShown ? "automations.address.hideSecret" : "automations.address.revealSecret")}</button>
            <button type="button" className="g99-auto-link" aria-label={t("automations.address.copySecretLabel")} onClick={() => void copySecret(credential.secret)}>{secretCopied ? t("automations.address.copied") : t("automations.address.copySecret")}</button>
          </div>
        ) : <p><code>{t("automations.address.secretUnknown")}</code></p>}
        <p>{t("automations.address.header")}</p>
        {webhook.eventTypes?.length ? <p>{t("automations.address.events", { events: webhook.eventTypes.join(", ") })}</p> : null}
        <button type="button" className="g99-auto-btn" data-size="sm" disabled={Boolean(actions.busy)} onClick={() => { if (window.confirm(t("automations.address.replaceConfirm"))) copyAddress(true); }}>
          <Icon name="rerun" size={14} />{t("automations.address.replace")}
        </button>
      </details>
    </section>
  );
}
