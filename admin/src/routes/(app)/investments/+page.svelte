<script lang="ts">
	import EmptyState from '#lib/components/EmptyState.svelte';
	import { badge, fmtDate, label, naira, percent } from '#lib/backoffice.ts';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	const sum = (k: 'principal' | 'interest') => data.investments.reduce((s, i) => s + i[k], 0);
</script>

<svelte:head><title>Investments | FinGlobe back office</title></svelte:head>

<div class="stack">
	<div class="page-head"><div><h1>Investments</h1><p class="muted small">Placed from a member’s page. Liquidate or roll over from the investment itself.</p></div></div>
	<div class="tabs">
		{#each [['active', 'Active'], ['matured', 'Matured, awaiting payout'], ['liquidated', 'Liquidated'], ['rolled_over', 'Rolled over'], ['cancelled', 'Cancelled'], ['all', 'All']] as [k, t] (k)}
			<a href="?status={k}" class:on={data.status === k}>{t}</a>
		{/each}
	</div>
	<div class="card flush">
		{#if data.investments.length}
			<div class="table-wrap">
				<table class="data">
					<thead><tr><th>Member</th><th class="num">Principal</th><th>Terms</th><th>Started</th><th>Matures</th><th class="num">Interest at maturity</th><th>Status</th></tr></thead>
					<tbody>
						{#each data.investments as i (i.id)}
							<tr>
								<td><a href="/investments/{i.id}"><b>{i.first_name} {i.surname}</b></a><div class="muted small mono">{i.member_no}</div></td>
								<td class="num">{naira(i.principal)}</td>
								<td>{i.tenure_months} mo @ {percent(i.rate_bp)}</td>
								<td>{fmtDate(i.start_date)}</td>
								<td class:neg={i.status === 'active' && i.maturity_date <= data.today}>{fmtDate(i.maturity_date)}</td>
								<td class="num">{naira(i.interest)}</td>
								<td><span class={badge(i.status)}>{label(i.status)}</span></td>
							</tr>
						{/each}
					</tbody>
					<tfoot><tr><td>Total</td><td class="num">{naira(sum('principal'))}</td><td colspan="3"></td><td class="num">{naira(sum('interest'))}</td><td></td></tr></tfoot>
				</table>
			</div>
		{:else}
			<EmptyState icon="growth" title={data.status === 'active' ? 'No active investments' : 'Nothing here'}>
				{data.status === 'active' ? 'Investments are placed from a member’s page (New investment tab) at the fixed rate in Settings.' : 'No investments match this filter.'}
			</EmptyState>
		{/if}
	</div>
</div>
