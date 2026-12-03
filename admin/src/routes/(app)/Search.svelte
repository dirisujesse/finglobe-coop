<script lang="ts">
	import { goto } from '$app/navigation';
	import Icon from '#lib/components/Icon.svelte';
	import type { SearchHit } from './search/+server.ts';

	let q = $state('');
	let hits = $state<SearchHit[]>([]);
	let open = $state(false);
	let index = $state(0);
	let input: HTMLInputElement | undefined = $state();
	let timer: ReturnType<typeof setTimeout> | undefined;
	let seq = 0;

	function search() {
		clearTimeout(timer);
		const term = q.trim();
		if (term.length < 2) {
			hits = [];
			return;
		}
		timer = setTimeout(async () => {
			const mine = ++seq;
			const res = await fetch(`/search?q=${encodeURIComponent(term)}`);
			if (mine !== seq || !res.ok) return;
			hits = await res.json();
			index = 0;
			open = true;
		}, 180);
	}

	function choose(hit: SearchHit | undefined) {
		if (!hit) return;
		open = false;
		q = '';
		hits = [];
		goto(hit.href);
	}

	function keydown(e: KeyboardEvent) {
		if (e.key === 'ArrowDown') {
			e.preventDefault();
			index = Math.min(index + 1, hits.length - 1);
		} else if (e.key === 'ArrowUp') {
			e.preventDefault();
			index = Math.max(index - 1, 0);
		} else if (e.key === 'Enter') {
			e.preventDefault();
			choose(hits[index]);
		} else if (e.key === 'Escape') {
			open = false;
			input?.blur();
		}
	}

	/** "/" focuses the search box from anywhere (unless typing in a field). */
	function globalKey(e: KeyboardEvent) {
		const t = e.target as HTMLElement;
		if (e.key === '/' && !['INPUT', 'TEXTAREA', 'SELECT'].includes(t.tagName) && !t.isContentEditable) {
			e.preventDefault();
			input?.focus();
		}
	}
	const LABEL = { member: 'Member', application: 'Application', voucher: 'Voucher' };
</script>

<svelte:window onkeydown={globalKey} />

<div class="search" role="search">
	<label class="box">
		<Icon name="search" size={16} />
		<span class="sr-only">Search members, applications and vouchers</span>
		<input
			bind:this={input}
			bind:value={q}
			oninput={search}
			onkeydown={keydown}
			onfocus={() => (open = hits.length > 0)}
			onblur={() => setTimeout(() => (open = false), 150)}
			placeholder="Search members, applications, vouchers…"
			autocomplete="off"
			role="combobox"
			aria-expanded={open}
			aria-controls="search-results"
			aria-autocomplete="list"
		/>
		<kbd aria-hidden="true">/</kbd>
	</label>
	{#if open}
		<ul id="search-results" class="results" role="listbox">
			{#each hits as hit, i (hit.href)}
				<li role="option" aria-selected={i === index}>
					<a href={hit.href} class:sel={i === index} onmousedown={(e) => { e.preventDefault(); choose(hit); }}>
						<span class="kind">{LABEL[hit.kind]}</span>
						<span class="t">{hit.title}</span>
						<span class="s">{hit.sub}</span>
					</a>
				</li>
			{:else}
				<li class="none">No matches for “{q}”.</li>
			{/each}
		</ul>
	{/if}
</div>

<style>
	.search {
		position: relative;
		flex: 1;
		max-width: 520px;
	}
	.box {
		display: flex;
		align-items: center;
		gap: 8px;
		height: 38px;
		padding: 0 10px;
		background: #fff;
		border: 1px solid var(--line-input);
		border-radius: var(--radius-sm);
		color: var(--muted);
	}
	.box:focus-within {
		border-color: var(--blue);
		outline: 2px solid var(--blue);
		outline-offset: -1px;
	}
	.box input {
		border: 0 !important;
		outline: none !important;
		height: 36px !important;
		padding: 0 !important;
		background: transparent !important;
		flex: 1;
	}
	kbd {
		font: 500 11px var(--mono);
		border: 1px solid var(--line-input);
		border-radius: var(--radius-xs);
		padding: 1px 6px;
		color: var(--muted);
	}
	.results {
		position: absolute;
		top: calc(100% + 6px);
		left: 0;
		right: 0;
		margin: 0;
		padding: 6px;
		list-style: none;
		background: #fff;
		border: 1px solid var(--line);
		border-radius: var(--radius-md);
		box-shadow: 0 16px 40px -12px rgba(14, 27, 61, 0.25);
		z-index: 30;
	}
	.results a {
		display: grid;
		grid-template-columns: 92px 1fr;
		gap: 0 10px;
		padding: 8px 10px;
		border-radius: var(--radius-sm);
		color: var(--navy);
	}
	.results a.sel,
	.results a:hover {
		background: #eef2fb;
	}
	.kind {
		grid-row: span 2;
		font: 600 11px var(--mono);
		text-transform: uppercase;
		letter-spacing: 0.06em;
		color: var(--muted);
		padding-top: 2px;
	}
	.t {
		font-weight: 600;
	}
	.s {
		font-size: 12.5px;
		color: var(--muted);
	}
	.none {
		padding: 10px;
		color: var(--muted);
		font-size: 14px;
	}
</style>
