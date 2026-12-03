<script lang="ts">
	import { SITE, absoluteUrl } from '@finglobe/shared/site.ts';

	interface Props {
		title: string;
		description: string;
		/** Path of the canonical URL, e.g. "/register". Query strings are deliberately left out. */
		path: string;
		noindex?: boolean;
		/** Structured data (schema.org) objects, emitted as JSON-LD. */
		jsonLd?: Record<string, unknown>;
	}

	let { title, description, path, noindex = false, jsonLd }: Props = $props();

	const canonical = $derived(absoluteUrl(path));
	const image = absoluteUrl(SITE.ogImage);
	// `<` is escaped so the JSON can't close the script tag early.
	const ld = $derived(jsonLd ? JSON.stringify(jsonLd).replace(/</g, '\\u003c') : '');
</script>

<svelte:head>
	<title>{title}</title>
	<meta name="description" content={description} />
	<link rel="canonical" href={canonical} />
	<meta name="robots" content={noindex ? 'noindex, follow' : 'index, follow, max-image-preview:large'} />

	<meta property="og:type" content="website" />
	<meta property="og:site_name" content={SITE.name} />
	<meta property="og:locale" content={SITE.locale} />
	<meta property="og:title" content={title} />
	<meta property="og:description" content={description} />
	<meta property="og:url" content={canonical} />
	<meta property="og:image" content={image} />
	<meta property="og:image:width" content="1200" />
	<meta property="og:image:height" content="630" />
	<meta property="og:image:alt" content="FinGlobe Cooperative: Cooperating for Financial Security, Investment and Wealth Creation." />

	<meta name="twitter:card" content="summary_large_image" />
	<meta name="twitter:title" content={title} />
	<meta name="twitter:description" content={description} />
	<meta name="twitter:image" content={image} />

	{#if ld}
		{@html `<script type="application/ld+json">${ld}</script>`}
	{/if}
</svelte:head>
