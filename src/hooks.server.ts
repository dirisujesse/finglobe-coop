import { error, redirect } from '@sveltejs/kit';
import type { Handle } from '@sveltejs/kit/hooks';
import { getDb } from '#lib/server/db/index.ts';
import { readSession } from '#lib/server/auth/session.ts';
import { getSettings } from '#lib/server/settings.ts';
import { isAdminHost } from '#lib/area.ts';

/** Back-office paths (on the admin subdomain) that work without being signed in. */
const PUBLIC = ['/login'];

export const handle: Handle = async ({ event, resolve }) => {
	event.locals.staff = null;
	const path = event.url.pathname;

	if (!isAdminHost(event.url.hostname)) {
		// The back office doesn't exist on the public site: same 404 as any unknown page.
		if (event.route.id?.startsWith('/admin')) error(404, 'Not Found');
		return resolve(event);
	}

	const db = await getDb();
	const staff = await readSession(db, event.cookies);
	event.locals.staff = staff;

	if (!PUBLIC.some((p) => path === p || path.startsWith(p + '/'))) {
		if (!staff) redirect(303, `/login${path === '/' ? '' : `?next=${encodeURIComponent(path + event.url.search)}`}`);
		if (!staff.mfaOk) redirect(303, '/login/2fa');
		// When the cooperative requires two-factor sign-in, staff without it can only set it up.
		if (!staff.totpEnabled && path !== '/account' && path !== '/logout') {
			const { require_2fa } = await getSettings(db);
			if (require_2fa) redirect(303, '/account?required=1');
		}
	}

	// Marks back-office pages so the browser-side router knows where it is (see hooks.ts).
	const response = await resolve(event, {
		transformPageChunk: ({ html }) => html.replace('<html lang="en-NG">', '<html lang="en-NG" data-area="bo">')
	});
	// Private pages: never indexed, cached, framed or leaked via Referer.
	response.headers.set('x-robots-tag', 'noindex, nofollow');
	response.headers.set('cache-control', 'no-store');
	response.headers.set('x-frame-options', 'DENY');
	response.headers.set('referrer-policy', 'no-referrer');
	return response;
};
