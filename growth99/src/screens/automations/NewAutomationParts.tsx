// Growth99 customization: the V6 "New automation" box inside upstream's dialog: what should happen, ideas to start
// from, who does it (with a suggested bot and why), a preview of the schedule read from the words, and Create. Create
// sends the words to the bot exactly as upstream's box does; "Set the schedule myself" opens upstream's own choice of
// editors. On phones and other skins upstream's box stays, with the bot picker below.
import { useEffect, useRef, useState, type CSSProperties } from "react";

import { BotAvatar } from "@/components/Avatar";
import { t } from "@/lib/i18n";
import { imeComposing } from "@/lib/send-key";
import { SIDEBAR_INLINE, useMediaQuery } from "@/lib/use-media-query";
import type { Bot } from "@/state/store";
import { robotColor } from "../team-apps-usage/Growth99Robot";
import { Icon } from "./icons";
import { MenuSelect } from "./MenuSelect";
import { useGrowth99Look } from "./parts";
import { firstRunText, schedulePreview, tellsYouText } from "./schedule-preview";
import { suggestBot } from "./suggest-bot";

const IDEAS = [
  { label: "Every morning, summarise…", text: "Every morning at 9 AM, summarise " },
  { label: "When a webhook arrives…", text: "When a webhook arrives, " },
  { label: "Every Monday, report on…", text: "Every Monday at 9 AM, report on " },
];

export function Growth99NewAutomation({ text, onText, bots, botId, onPick, onSend, onClose, onYourself }: {
  text: string;
  onText: (text: string) => void;
  bots: readonly Bot[];
  botId: string;
  onPick: (id: string) => void;
  onSend: () => void;
  onClose: () => void;
  onYourself: () => void;
}) {
  const growth99 = useGrowth99Look();
  const desktop = useMediaQuery(SIDEBAR_INLINE);
  const [picked, setPicked] = useState(false);
  const fieldRef = useRef<HTMLTextAreaElement>(null);
  const suggestion = suggestBot(text, bots);
  const suggestedId = suggestion?.botId;
  useEffect(() => { if (!picked && suggestedId && suggestedId !== botId) onPick(suggestedId); }, [picked, suggestedId, botId, onPick]);
  if (!growth99 || !desktop) return null;

  const bot = bots.find((candidate) => candidate.id === botId);
  const preview = schedulePreview(text);
  const place = bot ? `In the chat with ${bot.name}` : "In the bot’s chat";
  const startWith = (idea: string) => {
    onText(idea);
    requestAnimationFrame(() => { const field = fieldRef.current; if (field) { field.focus(); field.setSelectionRange(idea.length, idea.length); } });
  };

  return (
    <div className="g99-newauto" data-g99-new-automation="">
      <div className="g99-newauto-head">
        <div>
          <h2>New automation</h2>
          <p>Say what should happen and when. The bot works out the schedule.</p>
        </div>
        <button type="button" className="g99-auto-icon" data-size="36" aria-label="Close" title="Close" onClick={onClose}><Icon name="close" size={19} /></button>
      </div>
      <label className="g99-newauto-field">
        <span>What should happen?</span>
        <textarea ref={fieldRef} autoFocus rows={3} value={text} placeholder={t("automations.newBox.placeholder")} onChange={(event) => onText(event.target.value)}
          onKeyDown={(event) => { if (event.key === "Enter" && !event.shiftKey && !imeComposing(event.nativeEvent)) { event.preventDefault(); onSend(); } }} />
      </label>
      <div className="g99-newauto-ideas">
        {IDEAS.map((idea) => <button key={idea.label} type="button" onClick={() => startWith(idea.text)}>{idea.label}</button>)}
      </div>
      {bots.length === 0 ? <p className="g99-newauto-warn">{t("automations.newBox.noBots")}</p> : (
        <div className="g99-newauto-who">
          <span>Who does it</span>
          <MenuSelect className="g99-menu-select g99-newauto-bot" label="Who does it" value={botId}
            onChange={(id) => { setPicked(true); onPick(id); }}
            options={bots.map((candidate) => ({ value: candidate.id, label: candidate.name, icon: <BotAvatar bot={candidate} size={22} /> }))}>
            {bot && (
              <span className="g99-newauto-face" aria-hidden="true" style={{ "--g99-auto-plate-identity": robotColor(bot.color, bot.mascotBodyColor) } as CSSProperties}>
                <BotAvatar bot={bot} size={20} />
              </span>
            )}
          </MenuSelect>
          {suggestion && suggestion.botId === botId && <span className="g99-newauto-why">{suggestion.reason}</span>}
        </div>
      )}
      {preview && (
        <div className="g99-newauto-preview" aria-live="polite">
          <div className="g99-newauto-preview-title"><Icon name="check" size={15} />Here’s what will be set up</div>
          <dl>
            <dt>Runs</dt><dd className="g99-newauto-runs">{preview.runs}</dd>
            {preview.firstRun !== undefined && <><dt>First run</dt><dd>{firstRunText(preview.firstRun)}</dd></>}
            <dt>Tells you</dt><dd>{tellsYouText(text, place)}</dd>
          </dl>
        </div>
      )}
      <div className="g99-newauto-foot">
        <button type="button" className="g99-auto-link" onClick={onYourself}>Set the schedule myself</button>
        <span>
          <button type="button" className="g99-auto-btn" onClick={onClose}>Cancel</button>
          <button type="button" className="g99-auto-btn" data-variant="primary" disabled={!text.trim() || !bot} onClick={onSend}>Create automation</button>
        </span>
      </div>
    </div>
  );
}

/** The bot picker with faces under upstream's own box, where the V6 box does not show (phones). */
export function NewAutomationBotPicker({ bots, botId, onPick }: { bots: readonly Bot[]; botId: string; onPick: (id: string) => void }) {
  const growth99 = useGrowth99Look();
  const desktop = useMediaQuery(SIDEBAR_INLINE);
  const chosen = bots.find((bot) => bot.id === botId);
  if (!growth99 || desktop) return null;
  return (
    <MenuSelect className="g99-menu-select g99-newauto-picker" label={t("automations.newBox.bot")} value={botId} onChange={onPick}
      options={bots.map((bot) => ({ value: bot.id, label: bot.name, icon: <BotAvatar bot={bot} size={24} /> }))}>
      {chosen && <BotAvatar bot={chosen} size={28} />}
    </MenuSelect>
  );
}
