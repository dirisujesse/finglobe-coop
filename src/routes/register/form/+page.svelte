<script lang="ts">
	/** Lists the paper application forms, one per membership category. */
	import Logo from '@finglobe/shared/components/Logo.svelte';
	import Seo from '#lib/components/Seo.svelte';
	import { SITE } from '@finglobe/shared/site.ts';
	import { FORMS } from './forms.ts';

	const a = SITE.address;
</script>

<Seo
	title="Paper application forms | FinGlobe Cooperative"
	description="Download and print the FinGlobe Cooperative Investor or Cooperator application form if you would rather apply on paper."
	path="/register/form"
/>

<div class="page">
	<header>
		<a href="/" aria-label="FinGlobe Cooperative — home"><Logo size={32} /></a>
		<a href="/register" class="online">Apply online instead</a>
	</header>

	<main>
		<span class="eyebrow">PAPER APPLICATION</span>
		<h1>Download a form</h1>
		<p class="lede">
			Prefer paper? Choose the form for the membership you want, print it, and fill it in by hand. Not sure which?
			<a href="/#membership">Compare memberships</a>.
		</p>

		<div class="cards">
			{#each Object.values(FORMS) as f (f.kind)}
				<article class="card" class:dark={f.kind === 'cooperator'}>
					<div class="tag">{f.status.toUpperCase()}</div>
					<h2>{f.category}</h2>
					<p class="summary">{f.summary}</p>
					<p class="terms">{f.terms}</p>
					<div class="actions">
						<a class="btn primary" href={f.pdf} download>Download PDF</a>
						<a class="btn" href={f.path}>View and print</a>
					</div>
				</article>
			{/each}
		</div>

		<p class="return">
			Return the completed form, with a passport photograph attached, to {a.streetAddress}, {a.addressLocality}, or email a clear scan of every page
			to <a href="mailto:{SITE.email}">{SITE.email}</a>.
		</p>
	</main>
</div>

<style>
	.page {
		min-height: 100vh;
		background: var(--bg, #f7f7f4);
	}
	header {
		max-width: 960px;
		margin: 0 auto;
		padding: 18px 24px;
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 16px;
	}
	.online {
		font-weight: 600;
		font-size: 14px;
	}
	main {
		max-width: 960px;
		margin: 0 auto;
		padding: 32px 24px 80px;
	}
	.eyebrow {
		font: 600 12px var(--mono);
		letter-spacing: 0.14em;
		color: var(--red);
	}
	h1 {
		margin: 10px 0 12px;
		font-size: clamp(32px, 5vw, 48px);
		line-height: 1.05;
		letter-spacing: -0.03em;
		color: var(--navy);
	}
	.lede {
		margin: 0 0 32px;
		max-width: 620px;
		font-size: 17px;
		line-height: 1.6;
		color: var(--text-2);
	}
	.lede a {
		font-weight: 600;
	}
	.cards {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(min(100%, 320px), 1fr));
		gap: 20px;
	}
	.card {
		background: #fff;
		border: 1px solid var(--line);
		border-radius: var(--radius-lg);
		padding: 28px;
		display: flex;
		flex-direction: column;
		gap: 10px;
	}
	.card.dark {
		background: var(--navy);
		border-color: var(--navy);
		color: #fff;
	}
	.tag {
		font: 600 11px var(--mono);
		letter-spacing: 0.14em;
		color: var(--muted);
	}
	.dark .tag {
		color: #9fb0d9;
	}
	h2 {
		margin: 0;
		font-size: 28px;
		letter-spacing: -0.02em;
	}
	.summary {
		margin: 0;
		font-size: 16px;
		line-height: 1.5;
	}
	.terms {
		margin: 0;
		font-size: 14px;
		line-height: 1.5;
		color: var(--muted);
		flex: 1;
	}
	.dark .terms {
		color: #c9d1e6;
	}
	.actions {
		display: flex;
		flex-wrap: wrap;
		gap: 10px;
		margin-top: 8px;
	}
	.btn {
		display: inline-flex;
		align-items: center;
		padding: 11px 18px;
		border-radius: var(--radius-sm);
		border: 1px solid var(--line);
		background: #fff;
		color: var(--navy);
		font: 600 15px var(--sans);
		text-decoration: none;
	}
	.btn.primary {
		background: var(--red);
		border-color: var(--red);
		color: #fff;
	}
	.dark .btn:not(.primary) {
		background: transparent;
		color: #fff;
		border-color: rgba(255, 255, 255, 0.35);
	}
	.return {
		margin: 28px 0 0;
		font-size: 14px;
		line-height: 1.6;
		color: var(--muted);
	}
</style>
