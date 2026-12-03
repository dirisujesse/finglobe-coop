/**
 * Firebase Analytics (Google Analytics 4) for the browser.
 *
 * - Loaded lazily after the page is interactive, so it never slows the first render.
 * - Only runs in production builds on the public site (never on localhost or the admin subdomain).
 * - Page views: Google's tag sends one automatically when it first loads (the landing page of a
 *   visit). Later client-side navigations don't reload the page, so those are sent manually.
 * - Never send personal details (names, emails, phone or bank numbers) in events.
 *
 * The web config below is public by design; it identifies the Firebase project and is not a secret.
 */
import { browser, dev } from '$app/env';
import type { Analytics } from '@firebase/analytics';

const firebaseConfig = {
	apiKey: 'AIzaSyB8-2URRUemVXowTudMJUPDNj1TDLGwNbM',
	authDomain: 'finglobe-co-op.firebaseapp.com',
	projectId: 'finglobe-co-op',
	storageBucket: 'finglobe-co-op.firebasestorage.app',
	messagingSenderId: '943553838335',
	appId: '1:943553838335:web:ef3c98676297d2817c60ca',
	measurementId: 'G-N7C3LMRQN7'
};

type Params = Record<string, string | number | boolean | undefined>;

let ready: Promise<{ analytics: Analytics; log: typeof import('@firebase/analytics').logEvent } | null> | undefined;

function enabled() {
	// Never on the back office: its addresses and staff activity must not go to Google.
	return browser && !dev && !['localhost', '127.0.0.1'].includes(location.hostname) && document.documentElement.dataset.area !== 'bo';
}

function load() {
	ready ??= (async () => {
		if (!enabled()) return null;
		try {
			const [{ initializeApp }, an] = await Promise.all([
				import('@firebase/app'),
				import('@firebase/analytics')
			]);
			if (!(await an.isSupported())) return null;
			const app = initializeApp(firebaseConfig);
			// Stops Firebase's own config call from adding a second page_view on top of gtag's initial one.
			const analytics = an.initializeAnalytics(app, { config: { send_page_view: false } });
			return { analytics, log: an.logEvent };
		} catch {
			return null; // blocked by an ad blocker, offline, etc.
		}
	})();
	return ready;
}

/** Loads analytics, which records the initial page view. Call once when the app starts. */
export function startAnalytics() {
	if (enabled()) void load();
}

/** Records an event. Safe to call anywhere; does nothing on the server, in dev, or if blocked. */
export function track(name: string, params: Params = {}) {
	if (!enabled()) return;
	void load().then((a) => a?.log(a.analytics, name, params));
}

export function trackPageView(url: URL, title: string) {
	track('page_view', {
		// Full URL so utm_* campaign tags are attributed; our URLs never contain personal data.
		page_location: url.origin + url.pathname + url.search,
		page_path: url.pathname,
		page_title: title
	});
}
