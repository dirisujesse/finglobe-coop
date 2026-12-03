// The landing page has no per-request data, so it is built to static HTML at deploy time.
// Cloudflare then serves it straight from its edge cache: faster for visitors and crawlers.
export const prerender = true;
