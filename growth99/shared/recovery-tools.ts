// Growth99 customization: which tools a backup AI counts as having (growth99/README.md, "Bot profile").

/** Whether an engine's capability lets it carry on with a tool the main AI has. "full-access" (`localComputerMcp` in
 * server/contracts.ts, Grok Build) counts: the engine has the tool, and a turn below Full access still never gets it. */
export const hasRecoveryTool = (capability: unknown): boolean => capability === true || capability === "full-access";
