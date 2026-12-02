// Growth99 customization: a model a person picked for a thread stays picked while its engine's last status check could
// not finish (`unverified`, server/harness/probe-hold.ts). Antigravity's checks often run past their limit, and upstream
// then moved the thread back to the bot's model for good. A pick that really cannot run now fails its turn with the
// engine's own error instead of quietly running elsewhere.

interface CheckedEngine {
  instanceId: string;
  snapshot: { unverified?: boolean };
}

export function trustPickedEngine<E extends CheckedEngine>(lookup: (instanceId: string) => E | undefined, picked: { instanceId: string }): (instanceId: string) => E | undefined {
  return (instanceId) => {
    const engine = lookup(instanceId);
    if (!engine || instanceId !== picked.instanceId || engine.snapshot.unverified !== true) return engine;
    const { unverified: _unverified, ...snapshot } = engine.snapshot;
    return { ...engine, snapshot } as E;
  };
}
