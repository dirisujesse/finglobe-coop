<script lang="ts">
	import '@finglobe/shared/styles/base.css';
	import { afterNavigate } from '$app/navigation';
	import { startAnalytics, track, trackPageView } from '#lib/analytics.ts';
	import type { LayoutProps } from './$types';

	let { children }: LayoutProps = $props();

	// The first page view of a visit is sent by Google's tag as it loads; later in-app navigations
	// are sent here. Hash-only jumps (#membership) are skipped.
	let lastPath = '';
	afterNavigate(({ to, type }) => {
		if (!to?.url) return;
		const key = to.url.pathname + to.url.search;
		if (key === lastPath) return;
		const first = lastPath === '';
		lastPath = key;
		if (first || type === 'enter') {
			startAnalytics();
			return;
		}
		// Wait a tick so the new page's <title> is in place.
		setTimeout(() => trackPageView(to.url, document.title));
	});

	/** Records clicks on "join" buttons and on phone / WhatsApp / email links anywhere on the site. */
	function onClick(e: MouseEvent) {
		const link = (e.target as Element | null)?.closest?.('a[href]');
		if (!(link instanceof HTMLAnchorElement)) return;
		const href = link.getAttribute('href') ?? '';
		const where = link.closest('section[id], header, footer');
		const location = where?.id || where?.tagName.toLowerCase() || 'page';
		if (href.startsWith('tel:')) track('contact', { method: 'phone', location });
		else if (href.includes('wa.me/')) track('contact', { method: 'whatsapp', location });
		else if (href.startsWith('mailto:')) track('contact', { method: 'email', location });
		else if (href.startsWith('/register'))
			track('cta_click', { location, membership: new URL(link.href).searchParams.get('cat') ?? undefined });
	}
</script>

<svelte:document onclick={onClick} />

<svelte:head>
	<link rel="icon" href="/favicon.ico" sizes="48x48" />
	<link rel="icon" href="/favicon.svg" type="image/svg+xml" />
	<link rel="icon" href="/favicon-32.png" sizes="32x32" type="image/png" />
	<link rel="apple-touch-icon" href="/apple-touch-icon.png" />
	<link rel="manifest" href="/manifest.webmanifest" />
</svelte:head>

{@render children()}
