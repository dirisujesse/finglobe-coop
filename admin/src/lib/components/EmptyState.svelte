<script lang="ts">
	import type { Snippet } from 'svelte';
	import Icon, { type IconName } from './Icon.svelte';

	let { icon, title, children, action }: { icon: IconName; title: string; children?: Snippet; action?: { href: string; label: string } | null } = $props();
</script>

<div class="empty-state">
	<span class="icon"><Icon name={icon} size={22} /></span>
	<h3>{title}</h3>
	{#if children}<p>{@render children()}</p>{/if}
	{#if action}<a class="btn primary small" href={action.href}>{action.label}</a>{/if}
</div>

<style>
	.empty-state {
		display: flex;
		flex-direction: column;
		align-items: center;
		text-align: center;
		gap: 8px;
		padding: 36px 20px;
	}
	.icon {
		width: 44px;
		height: 44px;
		border-radius: 50%;
		background: #eef2fb;
		color: var(--blue);
		display: grid;
		place-items: center;
		margin-bottom: 4px;
	}
	h3 {
		font-size: 15.5px;
	}
	p {
		max-width: 440px;
		font-size: 14px;
		color: var(--muted);
		line-height: 1.5;
	}
	a {
		margin-top: 6px;
	}
</style>
