<script lang="ts">
	import type { Snippet } from 'svelte';
	import Logo from '#lib/components/Logo.svelte';

	let { title, intro, children }: { title: string; intro?: string; children: Snippet } = $props();
</script>

<main class="auth">
	<div class="card auth-card">
		<a href="/" aria-label="FinGlobe Cooperative — public site"><Logo size={30} /></a>
		<div class="stack" style="gap: 6px">
			<span class="eyebrow" style="font-size: 11.5px">BACK OFFICE</span>
			<h1>{title}</h1>
			{#if intro}<p class="muted">{intro}</p>{/if}
		</div>
		{@render children()}
	</div>
</main>

<style>
	.auth {
		min-height: 100vh;
		display: grid;
		place-items: center;
		padding: 24px 16px;
		background: var(--bo-bg);
	}
	.auth-card {
		width: 100%;
		max-width: 420px;
		padding: 28px;
		gap: 20px;
	}
</style>
