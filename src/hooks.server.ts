import { redirect } from '@sveltejs/kit';
import type { Handle } from '@sveltejs/kit/hooks';
import { getDb } from '#lib/server/db/index.ts';
import { readSession } from '#lib/server/auth/session.ts';
import { getSettings } from '#lib/server/settings.ts';

/** Paths under /admin that work without being signed in. */
const PUBLIC_ADMIN = ['/admin/login'];

export const handle: Handle = async ({ event, resolve }) => {
	event.locals.staff = null;
	const path = event.url.pathname;

	if (path !== '/admin' && !path.startsWith('/admin/')) return resolve(event);

	const db = await getDb();
	const staff = await readSession(db, event.cookies);
	event.locals.staff = staff;

	if (!PUBLIC_ADMIN.some((p) => path === p || path.startsWith(p + '/'))) {
		if (!staff) redirect(303, `/admin/login?next=${encodeURIComponent(path + event.url.search)}`);
		if (!staff.mfaOk) redirect(303, '/admin/login/2fa');
		// When the cooperative requires two-factor sign-in, staff without it can only set it up.
		if (!staff.totpEnabled && path !== '/admin/account' && path !== '/admin/logout') {
			const { require_2fa } = await getSettings(db);
			if (require_2fa) redirect(303, '/admin/account?required=1');
		}
	}

	const response = await resolve(event);
	// Private pages: never indexed, cached, framed or leaked via Referer.
	response.headers.set('x-robots-tag', 'noindex, nofollow');
	response.headers.set('cache-control', 'no-store');
	response.headers.set('x-frame-options', 'DENY');
	response.headers.set('referrer-policy', 'same-origin');
	return response;
};
