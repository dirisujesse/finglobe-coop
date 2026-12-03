<script lang="ts">
	import { page } from '$app/state';
	import Logo from '@finglobe/shared/components/Logo.svelte';

	const notFound = $derived(page.status === 404);
</script>

<svelte:head>
	<title>{notFound ? 'Page not found' : 'Something went wrong'} | FinGlobe Cooperative</title>
	<meta name="robots" content="noindex" />
</svelte:head>

<main>
	<a href="/" aria-label="FinGlobe Cooperative — home"><Logo /></a>
	<span class="eyebrow">ERROR {page.status}</span>
	<h1>{notFound ? 'We couldn’t find that page.' : 'Something went wrong on our side.'}</h1>
	<p>
		{notFound
			? 'The link may be out of date. You can head back home or start your membership application.'
			: 'Please try again in a moment. If it keeps happening, reach us on WhatsApp 0703 057 9640.'}
	</p>
	<div class="links">
		<a href="/" class="btn primary">Back to home</a>
		<a href="/register" class="btn">Become a member</a>
	</div>
</main>

<style>
	main {
		max-width: 640px;
		margin: 0 auto;
		padding: clamp(48px, 10vw, 120px) 24px;
		display: flex;
		flex-direction: column;
		gap: 20px;
		align-items: flex-start;
	}
	h1 {
		margin: 0;
		font-size: clamp(32px, 5vw, 48px);
		line-height: 1.06;
		letter-spacing: -0.03em;
	}
	p {
		margin: 0;
		font-size: 17px;
		line-height: 1.6;
		color: var(--text-2);
	}
	.links {
		display: flex;
		flex-wrap: wrap;
		gap: 12px;
	}
	.btn {
		padding: 14px 22px;
		border-radius: var(--radius-sm);
		font-weight: 600;
		border: 1px solid var(--line-input);
		background: #fff;
		color: var(--navy);
	}
	.btn.primary {
		background: var(--blue);
		border-color: var(--blue);
		color: #fff;
	}
	.btn.primary:hover {
		background: var(--navy);
	}
</style>
