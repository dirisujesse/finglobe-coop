// Not prerendered on purpose: Cloudflare serves prerendered files before the app runs, on every
// hostname, so admin.finglobecoop.com/ would show the landing page instead of the back office.
// The page is still fully server-rendered HTML, which is what search engines need.
export const prerender = false;
