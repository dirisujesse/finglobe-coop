<script lang="ts">
	import { badge, fmtDate, naira, percent } from '#lib/backoffice.ts';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	const s = $derived(data.stats);
</script>

<svelte:head><title>Dashboard | FinGlobe back office</title></svelte:head>

<div class="stack">
	<div class="page-head">
		<div>
			<div class="crumbs">{fmtDate(data.today)}</div>
			<h1>Dashboard</h1>
		</div>
		<div class="actions">
			<a class="btn" href="/admin/members/new">Add member</a>
			<a class="btn primary" href="/admin/applications">Review applications{s.counts.pending ? ` (${s.counts.pending})` : ''}</a>
		</div>
	</div>

	<div class="stats">
		<div class="stat"><span class="label">Cash &amp; bank</span><span class="value">{naira(s.cash)}</span></div>
		<div class="stat"><span class="label">Member savings</span><span class="value">{naira(s.savings)}</span></div>
		<div class="stat"><span class="label">Investments held</span><span class="value">{naira(s.investments)}</span><span class="sub">{s.counts.active_investments} active</span></div>
		<div class="stat"><span class="label">Share capital</span><span class="value">{naira(s.shares)}</span></div>
		<div class="stat"><span class="label">Loans outstanding</span><span class="value">{naira(s.loans)}</span><span class="sub">{s.counts.active_loans} active</span></div>
		<div class="stat">
			<span class="label">Surplus this year</span>
			<span class="value" class:neg={s.incomeYtd - s.expenseYtd < 0}>{naira(s.incomeYtd - s.expenseYtd)}</span>
			<span class="sub">Income {naira(s.incomeYtd)} · costs {naira(s.expenseYtd)}</span>
		</div>
		<div class="stat"><span class="label">Active members</span><a class="value" href="/admin/members">{s.counts.members}</a><span class="sub">{s.counts.cooperators} cooperators</span></div>
		<div class="stat"><span class="label">Pending applications</span><a class="value" href="/admin/applications">{s.counts.pending}</a></div>
	</div>

	<div class="cols">
		<section class="card flush">
			<div class="card-head"><h2>Investments maturing within a month</h2><a href="/admin/investments?status=active" class="small">All investments</a></div>
			{#if s.maturing.length}
				<div class="table-wrap">
					<table class="data">
						<thead><tr><th>Member</th><th class="num">Principal</th><th>Matures</th></tr></thead>
						<tbody>
							{#each s.maturing as i (i.id)}
								<tr>
									<td><a href="/admin/investments/{i.id}">{i.first_name} {i.surname}</a> <span class="muted small mono">{i.member_no}</span></td>
									<td class="num">{naira(i.principal)}<div class="muted small">{i.tenure_months} mo @ {percent(i.rate_bp)}</div></td>
									<td class:neg={i.maturity_date <= data.today}>{fmtDate(i.maturity_date)}</td>
								</tr>
							{/each}
						</tbody>
					</table>
				</div>
			{:else}
				<p class="empty">Nothing maturing in the next month.</p>
			{/if}
		</section>

		<section class="card flush">
			<div class="card-head"><h2>Loans in arrears</h2><a href="/admin/loans" class="small">Loan book</a></div>
			{#if s.overdue.length}
				<div class="table-wrap">
					<table class="data">
						<thead><tr><th>Member</th><th class="num">Arrears</th><th class="num">Outstanding</th></tr></thead>
						<tbody>
							{#each s.overdue as l (l.id)}
								<tr>
									<td><a href="/admin/loans/{l.id}">{l.first_name} {l.surname}</a> <span class="muted small mono">{l.member_no}</span></td>
									<td class="num neg">{naira(l.arrears)}</td>
									<td class="num">{naira(l.outstanding)}</td>
								</tr>
							{/each}
						</tbody>
					</table>
				</div>
			{:else}
				<p class="empty">No loans are behind schedule.</p>
			{/if}
		</section>

		<section class="card flush">
			<div class="card-head"><h2>Latest applications</h2><a href="/admin/applications" class="small">All applications</a></div>
			{#if data.recent.length}
				<div class="table-wrap">
					<table class="data">
						<tbody>
							{#each data.recent as a (a.ref)}
								<tr>
									<td><a href="/admin/applications/{a.ref}">{a.full_name}</a><div class="muted small">{a.category} · {fmtDate(a.created_at)}</div></td>
									<td class="num"><span class={badge(a.status)}>{a.status}</span></td>
								</tr>
							{/each}
						</tbody>
					</table>
				</div>
			{:else}
				<p class="empty">No applications yet.</p>
			{/if}
		</section>
	</div>
</div>
