import { browser } from '$app/env';
import type { Reroute } from '@sveltejs/kit/hooks';
import { isAdminHost } from '#lib/area.ts';

/**
 * On the admin subdomain every path maps onto the back-office routes in src/routes/admin, so
 * admin.finglobecoop.com/members is the members page. The public domain never maps there.
 *
 * In the browser we only check a marker the server puts on back-office pages, so the public
 * site's JavaScript never contains the admin hostname (the server-side branch is removed from
 * the browser build).
 */
export const reroute: Reroute = ({ url }) => {
	const backOffice = browser ? document.documentElement.dataset.area === 'bo' : isAdminHost(url.hostname);
	if (backOffice) return url.pathname === '/' ? '/admin' : '/admin' + url.pathname;
};
