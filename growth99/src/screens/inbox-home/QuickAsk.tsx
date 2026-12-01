import { useState, type FormEvent } from "react";

import { BotAvatar } from "@/components/Avatar";
import { botFaces, type BotFace } from "@/components/SidebarBotActivity";
import { SidebarPopoverMenu } from "@/components/SidebarPopoverMenu";
import { closeInbox } from "@/state/inbox";
import { sameJson } from "@/state/same-json";
import { useStoreDispatch, useStoreSelector } from "@/state/store-select";
import { closeHome } from "./home-state";

export function Face({ bot, size }: { bot: BotFace; size: number }) {
  return <BotAvatar bot={bot} size={size} state="happy" motion="none" motionKey={0} animated={false} />;
}

const CHEVRON = "M6 9l6 6 6-6";
const SEND = "M12 19V5 M5 12l7-7 7 7";

/** Pick a bot, type the task and send: the message lands in that bot's open conversation, which then shows. */
export function QuickAsk() {
  const dispatch = useStoreDispatch();
  const bots = useStoreSelector((state) => botFaces(state.bots.filter((bot) => !bot.hidden)), sameJson);
  const selected = useStoreSelector((state) => state.selectedId);
  const [picked, setPicked] = useState<string | null>(null);
  const [text, setText] = useState("");
  const bot = bots.find((one) => one.id === picked) ?? bots.find((one) => one.id === selected) ?? bots[0];
  if (!bot) return null;

  const send = (event: FormEvent) => {
    event.preventDefault();
    const message = text.trim();
    if (!message) return;
    dispatch({ type: "select", id: bot.id });
    dispatch({ type: "send", botId: bot.id, text: message });
    setText("");
    closeHome();
    closeInbox();
  };

  return (
    <form className="g99-ask" onSubmit={send}>
      <SidebarPopoverMenu
        ariaLabel="Choose a bot"
        triggerLabel={`Choose a bot, ${bot.name} selected`}
        triggerClassName="g99-ask-bot"
        items={bots.map((one) => ({
          key: one.id, label: one.name ?? "", active: one.id === bot.id,
          icon: <Face bot={one} size={20} />,
          onSelect: () => setPicked(one.id),
        }))}
        renderTrigger={() => (
          <>
            <Face bot={bot} size={26} />
            <span className="g99-ask-bot-name">{bot.name}</span>
            <svg aria-hidden="true" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d={CHEVRON} /></svg>
          </>
        )}
      />
      <input type="text" className="g99-ask-input" value={text} onChange={(event) => setText(event.target.value)}
        aria-label="What do you want done?" placeholder="What do you want done?" />
      <button type="submit" className="g99-ask-send" aria-label="Send" disabled={!text.trim()}>
        <svg aria-hidden="true" width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d={SEND} /></svg>
      </button>
    </form>
  );
}
