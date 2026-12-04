// Growth99 customization: whether a saved model can still run on its engine instance. Upstream runs a model its catalog
// does not list: Claude, Codex and most engines take any id. So a model only counts as gone when its account was
// removed, or when its engine refuses ids outside the list it gave and the model is not on it.
import type { ModelCatalog } from "../../../server/contracts.ts";
import { splitAntigravityThinking } from "../../../server/drivers/antigravity-models.ts";

export interface CatalogEngine {
  driverKind?: string;
  models: { default: string; options: ReadonlyArray<Pick<ModelCatalog["options"][number], "id" | "variants">> };
  modelsUnconfirmed?: boolean;
}

export type GoneReason = "account-removed" | "model-not-offered";

/** Antigravity 1.x refuses any other id: "Unknown model ID: <id> (session/set_config_option)". */
const LISTED_IDS_ONLY: ReadonlySet<string> = new Set(["antigravityAgent"]);

export function offers(engine: CatalogEngine, model: string): boolean {
  return model === engine.models.default || engine.models.options.some((option) => option.id === model);
}

export function modelGone(selection: { instanceId: string; model: string }, engine: (instanceId: string) => CatalogEngine | undefined): GoneReason | null {
  const target = engine(selection.instanceId);
  if (!target) return "account-removed";
  if (!LISTED_IDS_ONLY.has(target.driverKind ?? "") || target.modelsUnconfirmed || target.models.options.length === 0) return null;
  if (offers(target, selection.model) || splitAntigravityThinking(selection.model, target.models.options, true)) return null;
  return "model-not-offered";
}
