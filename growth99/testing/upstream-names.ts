// Upstream's own tests assert upstream's product name ("MausBot"); they run with it, so a merge never has to rewrite
// them. The app, and Growth99's tests, use the Growth99 name.
(globalThis as { __growth99UpstreamNames?: boolean }).__growth99UpstreamNames = true;
process.env.GROWTH99_UPSTREAM_NAMES = "1";
