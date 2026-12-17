/** G99_MAX_WORKSPACE_BOTS (100 to 300) sets upstream's OMB_MAX_WORKSPACE_BOTS on servers that do not set that one. */
export function withGrowth99BotLimit(env: NodeJS.ProcessEnv): NodeJS.ProcessEnv {
  const configured = env.G99_MAX_WORKSPACE_BOTS;
  if (env.OMB_MAX_WORKSPACE_BOTS?.trim() || !configured || !/^\d{3}$/.test(configured)) return env;
  const limit = Number(configured);
  return limit >= 100 && limit <= 300 ? { ...env, OMB_MAX_WORKSPACE_BOTS: configured } : env;
}
