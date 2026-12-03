<script lang="ts">
	import { badge, fmtDate, label, naira, percent } from '#lib/backoffice.ts';
	import EmptyState from '#lib/components/EmptyState.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	const VIEWS: [string, string, number | null][] = $derived([
		['pending', 'Waiting for approval', data.counts.pending],
		['approved', 'Approved, to pay out', data.counts.approved],
		['closed', 'Closed', null]
	]);
</script>

<svelte:head><title>Loan requests | FinGlobe back office</title></svelte:head>

<div class="stack">
	<div class="page-head">
		<div>
			<h1>Loan requests</h1>
			<p class="muted small">Record a request from the member’s page. An administrator approves or declines it, then it is paid out from here.</p>
		</div>
	</div>
	<section class="card flush">
		<nav class="tabs pad" aria-label="Request status">
			{#each VIEWS as [key, text, n] (key)}
				<a href="?view={key}" class:on={data.view === key} aria-current={data.view === key ? 'page' : undefined}>{text}{n ? ` (${n})` : ''}</a>
			{/each}
		</nav>
		{#if data.requests.length}
			<div class="table-wrap">
				<table class="data">
					<thead><tr><th>Request</th><th>Member</th><th class="num">Amount</th><th>Terms</th><th>Purpose</th><th>Requested</th><th>Status</th></tr></thead>
					<tbody>
						{#each data.requests as r (r.id)}
							<tr>
								<td><a href="/loan-requests/{r.id}" class="mono">#{r.id}</a></td>
								<td><a href="/members/{r.member_id}">{r.first_name} {r.surname}</a> <span class="mono muted small">{r.member_no}</span></td>
								<td class="num">{naira(r.amount)}</td>
								<td class="small">{r.tenure_months} mo @ {percent(r.rate_bp)} flat</td>
								<td class="small">{r.purpose || '—'}</td>
								<td class="small">{fmtDate(r.requested_at)}<br /><span class="muted">{r.requested_by_email}</span></td>
								<td><span class={badge(r.status)}>{label(r.status)}</span></td>
							</tr>
						{/each}
					</tbody>
				</table>
			</div>
		{:else}
			<EmptyState icon="request" title={data.view === 'pending' ? 'Nothing waiting for approval' : data.view === 'approved' ? 'Nothing to pay out' : 'No closed requests yet'}>
				To request a loan for a member, open their page and choose “Request a loan”.
			</EmptyState>
		{/if}
	</section>
</div>

<style>
	.pad {
		padding: 8px 20px 0;
	}
</style>
