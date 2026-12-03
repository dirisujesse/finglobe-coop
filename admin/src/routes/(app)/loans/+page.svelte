<script lang="ts">
	import EmptyState from '#lib/components/EmptyState.svelte';
	import { badge, fmtDate, naira, percent } from '#lib/backoffice.ts';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	const sum = (k: 'principal' | 'outstanding' | 'arrears') => data.loans.reduce((s, l) => s + l[k], 0);
</script>

<svelte:head><title>Loans | FinGlobe back office</title></svelte:head>

<div class="stack">
	<div class="page-head">
		<div><h1>Loan book</h1><p class="muted small">New loans are disbursed from a member’s page; a member can’t borrow more than they’ve contributed.</p></div>
	</div>
	<div class="tabs">
		{#each [['active', 'Active'], ['arrears', 'In arrears'], ['repaid', 'Repaid'], ['cancelled', 'Cancelled'], ['all', 'All']] as [k, t] (k)}
			<a href="?status={k}" class:on={data.status === k}>{t}</a>
		{/each}
	</div>
	<div class="card flush">
		{#if data.loans.length}
			<div class="table-wrap">
				<table class="data">
					<thead><tr><th>Member</th><th class="num">Principal</th><th>Terms</th><th>Disbursed</th><th>Next due</th><th class="num">Arrears</th><th class="num">Outstanding</th><th>Status</th></tr></thead>
					<tbody>
						{#each data.loans as l (l.id)}
							<tr>
								<td><a href="/loans/{l.id}"><b>{l.first_name} {l.surname}</b></a><div class="muted small mono">{l.member_no}</div></td>
								<td class="num">{naira(l.principal)}</td>
								<td>{l.tenure_months} mo @ {percent(l.rate_bp)} flat<div class="muted small">{naira(l.instalment)}/month</div></td>
								<td>{fmtDate(l.disbursed_on)}</td>
								<td>{fmtDate(l.next_due)}</td>
								<td class="num" class:neg={l.arrears > 0}>{l.arrears ? naira(l.arrears) : '—'}</td>
								<td class="num">{naira(l.outstanding)}</td>
								<td><span class={badge(l.status)}>{l.status}</span></td>
							</tr>
						{/each}
					</tbody>
					<tfoot><tr><td>Total</td><td class="num">{naira(sum('principal'))}</td><td colspan="3"></td><td class="num">{naira(sum('arrears'))}</td><td class="num">{naira(sum('outstanding'))}</td><td></td></tr></tfoot>
				</table>
			</div>
		{:else}
			{#if data.status === 'active' || data.status === 'all'}
				<EmptyState icon="loan" title="No loans yet">Loans are disbursed from a member’s page (New loan tab). A member can borrow up to their savings plus shares, less what they already owe.</EmptyState>
			{:else}
				<EmptyState icon="loan" title="Nothing here">No loans are {data.status === 'arrears' ? 'in arrears' : data.status}.</EmptyState>
			{/if}
		{/if}
	</div>
</div>
