// Growth99 customization: for people who may change a bot (admins, the owner), a model picked in a chat becomes the bot's
// model too, as asking the bot does, so every new chat starts on it. Members' picks stay with their thread: a member
// never changes a shared bot for everyone.
import { signedInAdmin } from "./me";

export function chatPickSetsDefault(): boolean {
  return signedInAdmin();
}
