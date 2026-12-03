import { SITE } from '@finglobe/shared/site.ts';

// Built once at deploy time; lastmod is the deploy date.
export const prerender = true;

const PAGES = [
	{ path: '/', changefreq: 'monthly', priority: '1.0' },
	{ path: '/register', changefreq: 'yearly', priority: '0.8' }
];

export function GET() {
	const lastmod = new Date().toISOString().slice(0, 10);
	const urls = PAGES.map(
		(p) =>
			`  <url>\n    <loc>${SITE.url}${p.path}</loc>\n    <lastmod>${lastmod}</lastmod>\n    <changefreq>${p.changefreq}</changefreq>\n    <priority>${p.priority}</priority>\n  </url>`
	).join('\n');

	return new Response(
		`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`,
		{ headers: { 'content-type': 'application/xml; charset=utf-8' } }
	);
}
