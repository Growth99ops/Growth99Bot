import { useEffect, useRef, useState, type FormEvent } from "react";
import { ArrowUp } from "lucide-react";

import { botFaces, type BotFace } from "@/components/SidebarBotActivity";
import { SidebarPopoverMenu } from "@/components/SidebarPopoverMenu";
import { closeInbox } from "@/state/inbox";
import { sameJson } from "@/state/same-json";
import { useStoreDispatch, useStoreSelector } from "@/state/store-select";
import { closeHome } from "./home-state";
import { RobotFace } from "./RobotFace";

export function Face({ bot, size }: { bot: BotFace; size: number }) {
  return <RobotFace bot={bot} size={size} />;
}

const CHEVRON = "M6 9l6 6 6-6";

/** Pick a bot, type the task and send: the message lands in that bot's open conversation, which then shows. `prompt`
 * fills the box (a suggestion on Home) for the person to send. */
export function QuickAsk({ prompt }: { prompt?: { text: string; at: number } | null }) {
  const dispatch = useStoreDispatch();
  const bots = useStoreSelector((state) => botFaces(state.bots.filter((bot) => !bot.hidden)), sameJson);
  const selected = useStoreSelector((state) => state.selectedId);
  const [picked, setPicked] = useState<string | null>(null);
  const [text, setText] = useState("");
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (!prompt) return;
    setText(prompt.text);
    input.current?.focus();
  }, [prompt]);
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
  const ask = `What should ${bot.name} do?`;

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
            <Face bot={bot} size={28} />
            <span className="g99-ask-bot-name">{bot.name}</span>
            <svg aria-hidden="true" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d={CHEVRON} /></svg>
          </>
        )}
      />
      <input ref={input} type="text" className="g99-ask-input" value={text} onChange={(event) => setText(event.target.value)} aria-label={ask} placeholder={ask} />
      <button type="submit" className="g99-btn" data-kind="primary" disabled={!text.trim()}><ArrowUp size={16} aria-hidden="true" />Send</button>
    </form>
  );
}
