export function workspaceBotLimit(cloud: boolean, configured: string | undefined): number {
  if (cloud || !configured || !/^\d{3}$/.test(configured)) return 100;
  const limit = Number(configured);
  return limit >= 100 && limit <= 300 ? limit : 100;
}
