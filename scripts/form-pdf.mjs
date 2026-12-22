/**
 * Prints the paper application forms to static/:
 *   /register/form/investor   → finglobe-investor-form.pdf
 *   /register/form/cooperator → finglobe-cooperator-form.pdf
 *
 *   npm run dev            # in another terminal
 *   npm run form:pdf       # optional: SITE_URL=http://localhost:5174
 *
 * Needs Playwright with Chromium (`npm i -D playwright && npx playwright install chromium`).
 */
import { chromium } from 'playwright';
import { fileURLToPath } from 'node:url';

const site = process.env.SITE_URL ?? 'http://localhost:5173';
const browser = await chromium.launch();
for (const kind of ['investor', 'cooperator']) {
	const out = fileURLToPath(new URL(`../static/finglobe-${kind}-form.pdf`, import.meta.url));
	const page = await browser.newPage();
	await page.goto(`${site}/register/form/${kind}`, { waitUntil: 'networkidle' });
	// Wait for every picture (the logo): a dev server can still be preparing it at networkidle.
	await page.waitForFunction(() => [...document.images].every((img) => img.complete && img.naturalWidth > 0));
	await page.emulateMedia({ media: 'print' });
	await page.pdf({ path: out, format: 'A4', printBackground: true, preferCSSPageSize: true });
	await page.close();
	console.log(`Saved ${out}`);
}
await browser.close();
