// Growth99 customization: New bot's saved default model can outlive what its engine offers (Antigravity dropped
// gemini-3.8-flash) or the account it names (removed). Every new bot then failed with 400 at creation. The defaults the
// app reads now name a model that can run: the same account's default model, or none, so the server picks one.

export interface DefaultSelection {
  instanceId: string;
  model: string;
  effort?: string;
  variant?: string;
}

export interface OfferingEngine {
  models: { default: string; options: ReadonlyArray<{ id: string }> };
}

export function withLiveDefaultModel<D extends { profile?: { modelSelection?: DefaultSelection } }>(defaults: D, engine: (instanceId: string) => OfferingEngine | undefined): D {
  const picked = defaults.profile?.modelSelection;
  if (!picked?.instanceId) return defaults;
  const target = engine(picked.instanceId);
  const { modelSelection: _stale, ...profile } = defaults.profile!;
  if (!target) return { ...defaults, profile };
  const offered = picked.model === target.models.default || target.models.options.some((option) => option.id === picked.model);
  if (offered || !target.models.default) return defaults;
  return { ...defaults, profile: { ...profile, modelSelection: { instanceId: picked.instanceId, model: target.models.default } } };
}
