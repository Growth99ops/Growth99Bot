// Growth99 customization: the one-line description and tag the model menu shows under each model's name. Engines list
// models by id and label only, so this is matched on the id; a model no rule knows shows its name alone.
interface ModelNote {
  tag?: "Recommended" | "Fast" | "Most capable";
  about: string;
}

const NOTES: ReadonlyArray<{ match: RegExp; note: ModelNote }> = [
  { match: /opus/i, note: { tag: "Most capable", about: "Most capable. Best for long, multi-step work" } },
  { match: /sonnet/i, note: { tag: "Recommended", about: "Balanced speed and depth for everyday work" } },
  { match: /haiku/i, note: { tag: "Fast", about: "Fast and light. Good for routines and quick replies" } },
  { match: /flash|[-_ ]mini\b|[-_ ]nano\b|[-_ ]lite\b|\bfast\b/i, note: { tag: "Fast", about: "Fast and light. Good for routines and quick replies" } },
  { match: /gemini.*pro|\bgpt-5|\bo3\b|grok-4|codex/i, note: { about: "Strong reasoning for long, multi-step work" } },
];

export function modelNote(id: string, label: string): ModelNote | null {
  const key = `${id} ${label}`;
  return NOTES.find((entry) => entry.match.test(key))?.note ?? null;
}
