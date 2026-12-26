const CLIENT_LENGTH = 28;

/** The name a bot shows in a client's meeting: the client's, then ours. Upstream adds " (notes)". */
export function meetingBotName(botName: string, clientName: string | undefined): string {
  const client = clientName?.replace(/[\p{C}\s]+/gu, " ").trim() ?? "";
  if (!client) return botName;
  const short = client.length <= CLIENT_LENGTH ? client : `${client.slice(0, CLIENT_LENGTH).replace(/\s+\S*$/, "") || client.slice(0, CLIENT_LENGTH)}`;
  return `${short} - Growth99`;
}
