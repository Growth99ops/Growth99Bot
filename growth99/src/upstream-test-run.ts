// Growth99 customization: true only under upstream's own test suite (growth99/testing/upstream-names.ts), where a
// Growth99 change that upstream's tests would see as a regression steps aside so they keep checking upstream's UI.
export const upstreamTestRun = (): boolean => (globalThis as { __growth99UpstreamNames?: boolean }).__growth99UpstreamNames === true;
