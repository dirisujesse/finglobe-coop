<script lang="ts">
	import { enhance } from '$app/forms';
	import { ENTRY_LABELS, fmtDate, naira, percent } from '#lib/backoffice.ts';
	import Icon from '#lib/components/Icon.svelte';
	import CashflowChart from '#lib/components/charts/CashflowChart.svelte';
	import TrendChart from '#lib/components/charts/TrendChart.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	const s = $derived(data.stats);
	const thisMonth = $derived(data.cashflow[data.cashflow.length - 1]);
	const savingsChange = $derived(data.savings.length > 1 ? data.savings[data.savings.length - 1].value - data.savings[data.savings.length - 2].value : 0);
	const done = $derived(data.checklist?.filter((c) => c.done).length ?? 0);
	const hour = new Date().getHours();
	const greeting = hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';
</script>

<svelte:head><title>Dashboard | FinGlobe back office</title></svelte:head>

<div class="stack">
	<div class="page-head">
		<div>
			<div class="crumbs">{fmtDate(data.today)}</div>
			<h1>{greeting}</h1>
		</div>
		<div class="actions">
			<a class="btn" href="/members/new"><Icon name="plus" size={16} />Add member</a>
			<a class="btn primary" href="/applications">Review applications{s.counts.pending ? ` (${s.counts.pending})` : ''}</a>
		</div>
	</div>

	{#if data.checklist}
		<section class="card setup">
			<div class="card-head">
				<div><h2>Get the back office ready</h2><p class="muted small">{done} of {data.checklist.length} done</p></div>
				{#if data.canDismiss}<form method="POST" action="?/dismiss" use:enhance><button class="linkish small">Hide this</button></form>{/if}
			</div>
			<div class="progress"><div style:width="{(done / data.checklist.length) * 100}%"></div></div>
			<ol class="steps">
				{#each data.checklist as c (c.label)}
					<li class:done={c.done}>
						<span class="tick">{#if c.done}<Icon name="check" size={14} />{/if}</span>
						{#if c.done}<span>{c.label}</span>{:else}<a href={c.href}>{c.label} <Icon name="arrow" size={14} /></a>{/if}
					</li>
				{/each}
			</ol>
		</section>
	{/if}

	<div class="stats kpis">
		<a class="stat" href="/reports?report=balance">
			<span class="label">Cash &amp; bank</span><span class="value">{naira(s.cash)}</span>
			<span class="sub">This month <span class="pos">+{naira(thisMonth.in)}</span> · <span class="neg">−{naira(thisMonth.out)}</span></span>
		</a>
		<a class="stat" href="/members">
			<span class="label">Member savings</span><span class="value">{naira(s.savings)}</span>
			<span class="sub">{savingsChange >= 0 ? '+' : ''}{naira(savingsChange)} this month</span>
		</a>
		<a class="stat" href="/investments">
			<span class="label">Investments held</span><span class="value">{naira(s.investments)}</span>
			<span class="sub">{s.counts.active_investments} active</span>
		</a>
		<a class="stat" href="/members?category=Cooperator">
			<span class="label">Share capital</span><span class="value">{naira(s.shares)}</span>
			<span class="sub">{s.counts.cooperators} cooperator{s.counts.cooperators === 1 ? '' : 's'}</span>
		</a>
		<a class="stat" href="/loans">
			<span class="label">Loans outstanding</span><span class="value">{naira(s.loans)}</span>
			<span class="sub">{s.counts.active_loans} active{s.overdue.length ? ` · ${s.overdue.length} in arrears` : ''}</span>
		</a>
		<a class="stat" href="/reports?report=income">
			<span class="label">Surplus this year</span>
			<span class="value" class:neg={s.incomeYtd - s.expenseYtd < 0}>{naira(s.incomeYtd - s.expenseYtd)}</span>
			<span class="sub">Income {naira(s.incomeYtd)} · costs {naira(s.expenseYtd)}</span>
		</a>
	</div>

	<div class="charts">
		<section class="card">
			<div class="card-head"><h2>Money in and out</h2><span class="muted small">Cash and bank, last 12 months</span></div>
			<CashflowChart data={data.cashflow} />
		</section>
		<section class="card">
			<div class="card-head"><h2>Member savings</h2><span class="muted small">Balance at month end</span></div>
			<TrendChart data={data.savings} label="Member savings" emptyText="Savings balances appear here once deposits are recorded." />
		</section>
	</div>

	<div class="cols">
		<section class="card flush">
			<div class="card-head"><h2>Needs attention</h2></div>
			{#if s.counts.pending || data.requests.pending || data.requests.approved || data.behind.count || s.maturing.length || s.overdue.length}
				<ul class="attention">
					{#if s.counts.pending}
						<li><Icon name="inbox" /><a href="/applications">{s.counts.pending} application{s.counts.pending === 1 ? '' : 's'} waiting for review</a></li>
					{/if}
					{#if data.requests.pending}
						<li><Icon name="request" /><a href="/loan-requests">{data.requests.pending} loan request{data.requests.pending === 1 ? '' : 's'} waiting for approval</a></li>
					{/if}
					{#if data.requests.approved}
						<li><Icon name="loan" /><a href="/loan-requests?view=approved">{data.requests.approved} approved loan{data.requests.approved === 1 ? '' : 's'} to pay out</a></li>
					{/if}
					{#if data.behind.count}
						<li class="warn"><Icon name="alert" /><span><a href="/arrears">{data.behind.count} member{data.behind.count === 1 ? ' is' : 's are'} behind on savings</a> <span class="muted small">({naira(data.behind.total)} in total)</span></span></li>
					{/if}
					{#each s.maturing as i (i.id)}
						<li><Icon name="growth" /><span><a href="/investments/{i.id}">{i.first_name} {i.surname}</a>’s {naira(i.principal)} investment {i.maturity_date <= data.today ? 'has matured' : 'matures'} {fmtDate(i.maturity_date)} <span class="muted small">({i.tenure_months} mo @ {percent(i.rate_bp)})</span></span></li>
					{/each}
					{#each s.overdue as l (l.id)}
						<li class="warn"><Icon name="alert" /><span><a href="/loans/{l.id}">{l.first_name} {l.surname}</a> is <b>{naira(l.arrears)}</b> behind on a loan repayment</span></li>
					{/each}
				</ul>
			{:else}
				<p class="empty">All clear: nothing is waiting, maturing this month or overdue.</p>
			{/if}
		</section>

		<section class="card flush">
			<div class="card-head"><h2>Recent activity</h2><a href="/books" class="small">All vouchers</a></div>
			{#if data.recent.length}
				<div class="table-wrap">
					<table class="data">
						<tbody>
							{#each data.recent as r (r.id)}
								<tr class:struck={r.reversed_by}>
									<td><a class="mono small" href="/books/{r.id}">#{r.id}</a></td>
									<td>{ENTRY_LABELS[r.type] ?? r.type}<div class="muted small">{r.member_id ? `${r.first_name} ${r.surname} · ` : ''}{fmtDate(r.entry_date)}</div></td>
									<td class="num">{naira(r.amount)}</td>
								</tr>
							{/each}
						</tbody>
					</table>
				</div>
			{:else}
				<p class="empty">Transactions you record will show up here.</p>
			{/if}
		</section>
	</div>
</div>

<style>
	.kpis .stat {
		color: inherit;
		transition: border-color 0.15s, box-shadow 0.15s;
	}
	.kpis .stat:hover {
		border-color: #c9d3ea;
		box-shadow: 0 6px 16px -10px rgba(14, 27, 61, 0.25);
	}
	.charts {
		display: grid;
		grid-template-columns: minmax(0, 3fr) minmax(0, 2fr);
		gap: 16px;
	}
	@media (max-width: 1100px) {
		.charts {
			grid-template-columns: 1fr;
		}
	}
	.setup {
		border-color: #d7e0f5;
		background: linear-gradient(180deg, #f6f8fe, #fff 60%);
	}
	.progress {
		height: 6px;
		background: var(--line-soft);
		border-radius: 3px;
		overflow: hidden;
	}
	.progress div {
		height: 100%;
		background: var(--green);
	}
	.steps {
		list-style: none;
		margin: 0;
		padding: 0;
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(260px, 1fr));
		gap: 8px 20px;
	}
	.steps li {
		display: flex;
		align-items: center;
		gap: 10px;
		font-size: 14px;
	}
	.steps li a {
		display: inline-flex;
		align-items: center;
		gap: 6px;
		font-weight: 600;
	}
	.steps li.done {
		color: var(--muted);
		text-decoration: line-through;
	}
	.tick {
		width: 20px;
		height: 20px;
		border-radius: 50%;
		border: 1.5px solid var(--line-input);
		display: grid;
		place-items: center;
		flex: none;
		color: #fff;
	}
	.done .tick {
		background: var(--green);
		border-color: var(--green);
	}
	.attention {
		list-style: none;
		margin: 0;
		padding: 6px 0;
	}
	.attention li {
		display: flex;
		gap: 10px;
		align-items: flex-start;
		padding: 10px 20px;
		font-size: 14px;
		border-bottom: 1px solid var(--line-soft);
		color: var(--blue);
	}
	.attention li:last-child {
		border-bottom: 0;
	}
	.attention li span {
		color: var(--navy);
	}
	.attention li.warn {
		color: var(--red);
	}
</style>
