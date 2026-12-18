import { redirect } from '@sveltejs/kit';
import type { Handle } from '@sveltejs/kit/hooks';
import { getDb } from '#lib/server/db/index.ts';
import { readSession } from '#lib/server/auth/session.ts';
import { getSettings } from '#lib/server/settings.ts';

/** Paths that work without being signed in. */
const PUBLIC = ['/login'];

export const handle: Handle = async ({ event, resolve }) => {
	const path = event.url.pathname;
	// Worker-internal requests (incoming mail) check their own key; see worker/mail-entry.js.
	if (path.startsWith('/internal/')) return resolve(event);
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

	const response = await resolve(event);
	// Private pages: never indexed, cached, framed or leaked via Referer.
	response.headers.set('x-robots-tag', 'noindex, nofollow');
	response.headers.set('cache-control', 'no-store');
	// An email's HTML is shown in a frame on our own pages; everything else may not be framed.
	if (!response.headers.has('x-frame-options')) response.headers.set('x-frame-options', 'DENY');
	response.headers.set('referrer-policy', 'no-referrer');
	return response;
};
