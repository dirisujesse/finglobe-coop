<script lang="ts">
	import '@finglobe/shared/styles/base.css';
	import './admin.css';
	import type { LayoutProps } from './$types';

	let { children }: LayoutProps = $props();
</script>

<svelte:head>
	<link rel="icon" href="/favicon.svg" type="image/svg+xml" />
</svelte:head>

<div class="bo">
	{@render children()}
</div>
