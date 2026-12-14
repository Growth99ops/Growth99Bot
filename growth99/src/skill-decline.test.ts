import { expect, it } from "vitest";
import { pendingApprovals } from "../../src/components/PendingApproval";
import { initialState, reducer, type Action, type Bot, type Message } from "../../src/state/store";
import { reflectSkillDecline } from "./skill-decline";

const action = { type: "decideRequest", behavior: "deny", threadId: "thread", requestId: "skill" } as const;
function waiting(requestId: string): Message {
  return {
    id: requestId, at: 1, role: "bot", kind: "options",
    card: {
      requestId, title: "Update skill", subtitle: "", options: ["Update", "Deny"], tool: "stage_skill",
      skillRequest: { version: 1, action: "update", requestId, botId: "bot", threadId: "thread", stagedId: requestId,
        name: "weekly-report", gist: "", warnings: [], createdAt: 1 },
    },
  };
}

it("releases the composer after a confirmed decline without a stream patch", () => {
  const bot = { id: "bot", threadId: "thread", messages: [waiting("skill")] } as Bot;
  let state = { ...initialState, bots: [bot] };
  const dispatch = (event: Action) => { state = reducer(state, event); };
  const pending = () => pendingApprovals(state.bots[0]!.messages).map(p => p.requestId);
  for (const response of [undefined, { ok: false, outcome: "rejected" }, { ok: true, outcome: "allowed-once" }]) {
    reflectSkillDecline(state, action, response, dispatch);
    expect(pending()).toEqual(["skill"]);
  }
  const rejection = { ok: true, outcome: "rejected" };
  reflectSkillDecline(state, { ...action, threadId: "other" }, rejection, dispatch);
  expect(pending()).toEqual(["skill"]);
  reflectSkillDecline(state, action, rejection, dispatch);
  expect(pending()).toEqual([]);
  state = { ...state, bots: [{ ...bot, messages: [waiting("skill"), waiting("another")] }] };
  reflectSkillDecline(state, action, rejection, dispatch);
  expect(pending()).toEqual(["another"]);
});
