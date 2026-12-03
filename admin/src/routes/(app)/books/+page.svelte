<script lang="ts">
	import EmptyState from '#lib/components/EmptyState.svelte';
	import { page } from '$app/state';
	import { fmtDate, naira } from '#lib/backoffice.ts';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	const pageUrl = (n: number) => {
		const u = new URL(page.url.href);
		u.searchParams.set('page', String(n));
		return u.pathname + u.search;
	};
</script>

<svelte:head><title>Books | FinGlobe back office</title></svelte:head>

<div class="stack">
	<div class="page-head">
		<div><h1>Books</h1><p class="muted small">Every transaction as a numbered voucher. Corrections are made by reversal, so nothing is ever deleted.</p></div>
		<div class="actions">
			<a class="btn" href="/books/export?from={data.from}&to={data.to}{data.type ? `&type=${data.type}` : ''}">Export CSV</a>
			<a class="btn primary" href="/books/new">Record income / expense</a>
		</div>
	</div>
	<form class="filters" method="GET">
		<label class="field"><span>From</span><input type="date" name="from" value={data.from} /></label>
		<label class="field"><span>To</span><input type="date" name="to" value={data.to} /></label>
		<label class="field"><span>Type</span>
			<select name="type"><option value="">All types</option>{#each Object.entries(data.types) as [k, v] (k)}<option value={k} selected={data.type === k}>{v}</option>{/each}</select>
		</label>
		<button class="btn">Filter</button>
	</form>
	<div class="card flush">
		{#if data.rows.length}
			<div class="table-wrap">
				<table class="data">
					<thead><tr><th>Voucher</th><th>Date</th><th>Type</th><th>Member</th><th>Details</th><th class="num">Amount</th><th>By</th></tr></thead>
					<tbody>
						{#each data.rows as r (r.id)}
							<tr class:struck={r.reversed_by}>
								<td><a class="mono" href="/books/{r.id}">#{r.id}</a></td>
								<td>{fmtDate(r.entry_date)}</td>
								<td>{data.types[r.type as keyof typeof data.types] ?? r.type}{r.reverses ? ` of #${r.reverses}` : ''}</td>
								<td>{#if r.member_id}<a href="/members/{r.member_id}">{r.member_name}</a>{:else}—{/if}</td>
								<td class="muted">{r.memo}{r.reference ? ` · ref ${r.reference}` : ''}</td>
								<td class="num">{naira(r.amount)}</td>
								<td class="muted small">{r.created_by_email.split('@')[0]}</td>
							</tr>
						{/each}
					</tbody>
				</table>
			</div>
		{:else}
			<EmptyState icon="book" title="No vouchers in this period" action={{ href: '/books/new', label: 'Record income or expense' }}>
				Member transactions are recorded from each member’s page; other income, expenses and opening balances from here. Try widening the dates.
			</EmptyState>
		{/if}
	</div>
	{#if data.page > 1 || data.more}
		<div class="filters">
			{#if data.page > 1}<a class="btn" href={pageUrl(data.page - 1)}>← Newer</a>{/if}
			{#if data.more}<a class="btn" href={pageUrl(data.page + 1)}>Older →</a>{/if}
		</div>
	{/if}
</div>
