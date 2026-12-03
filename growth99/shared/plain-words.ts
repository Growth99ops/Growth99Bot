// Growth99 customization: upstream's English words the owner's UX review replaced (vocabulary §6.7, m-2, P-2), applied
// to every translated string in t() together with the product name, so the locale files stay untouched.

const WHOLE = new Map<string, string>([
  ["Add Skill Burger", "Save these steps"],
  ["Skill Burgers your bots make show up here.", "Steps your bots save show up here."],
  ["Add one from the card after a bot finishes a job.", "Save them from the Steps card after a bot finishes its work."],
  ["Message {name}", "Ask {name}…"],
  ["Working on a task. Its screen shows here soon; open full view to watch it live.", "It is working now. Press Watch to see its screen live."],
  ["Pages, files, and apps this bot makes show up here", "Nothing here yet. Pages, files and apps this bot makes show up here: ask it in the chat to make one."],
  ["Stop this bot's turn before changing its model", "Stop the current reply before changing the model"],
  ["Stop this thread's turn before changing its model", "Stop the current reply before changing the model"],
]);

const PARTS: ReadonlyArray<[RegExp, string]> = [
  [/Skill Burgers/g, "Saved steps"],
  [/Skill Burger/g, "Steps"],
];

export function plainWords(text: string): string {
  const whole = WHOLE.get(text);
  if (whole !== undefined) return whole;
  if (!text.includes("Skill Burger")) return text;
  return PARTS.reduce((result, [pattern, words]) => result.replace(pattern, words), text);
}
