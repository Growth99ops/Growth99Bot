// Growth99 customization: upstream's Apps pop-up is "Connected tools", the name Settings and the nav use (owner QA M-5).

export const CONNECTED_TOOLS_TITLE = "Connected tools";

/** Upstream's line that the connection service is not set up says nothing can be connected; with tools already
 * connected it contradicts the count beside the title, so it shows only while none is, or when it names the hosted
 * tools that are. */
export const setupNoticeShown = (connected: number, hostedConnected: number): boolean => connected === 0 || hostedConnected > 0;
