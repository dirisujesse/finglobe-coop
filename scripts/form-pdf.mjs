/**
 * Prints the paper membership form (/register/form) to static/finglobe-membership-form.pdf.
 *
 *   npm run dev            # in another terminal
 *   npm run form:pdf       # optional: FORM_URL=http://localhost:5174/register/form
 *
 * Needs Playwright with Chromium (`npm i -D playwright && npx playwright install chromium`).
 */
import { chromium } from 'playwright';
import { fileURLToPath } from 'node:url';

const url = process.env.FORM_URL ?? 'http://localhost:5173/register/form';
const out = fileURLToPath(new URL('../static/finglobe-membership-form.pdf', import.meta.url));

const browser = await chromium.launch();
const page = await browser.newPage();
await page.goto(url, { waitUntil: 'networkidle' });
await page.emulateMedia({ media: 'print' });
await page.pdf({ path: out, format: 'A4', printBackground: true, preferCSSPageSize: true });
await browser.close();
console.log(`Saved ${out}`);
