<script lang="ts">
	import { fmtDate, naira } from '#lib/backoffice.ts';
	import { SITE } from '@finglobe/shared/site.ts';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	const total = (rows: { amount: number }[]) => rows.reduce((s, r) => s + r.amount, 0);
	const tb = $derived({ dr: data.trial.reduce((s, a) => s + a.dr, 0), cr: data.trial.reduce((s, a) => s + a.cr, 0) });
	const surplus = $derived(total(data.income) - total(data.expenses));
	const reports = [
		['trial', 'Trial balance'],
		['income', 'Income statement'],
		['balance', 'Balance sheet']
	];
	const title = $derived(reports.find(([k]) => k === data.report)?.[1]);
</script>

<svelte:head><title>{title} | FinGlobe back office</title></svelte:head>

{#snippet section(name: string, rows: { code: string; name: string; amount: number }[], totalLabel: string)}
	<tbody>
		<tr><td colspan="2"><b>{name}</b></td></tr>
		{#each rows as r (r.code + r.name)}<tr><td><span class="mono muted">{r.code}</span> {r.name}</td><td class="num">{naira(r.amount)}</td></tr>{/each}
		<tr><td><b>{totalLabel}</b></td><td class="num"><b>{naira(total(rows))}</b></td></tr>
	</tbody>
{/snippet}

<div class="stack">
	<div class="page-head no-print">
		<div><h1>Reports</h1></div>
		<form class="filters" method="GET">
			<input type="hidden" name="report" value={data.report} />
			{#if data.report === 'income'}<label class="field"><span>From</span><input type="date" name="from" value={data.from} /></label>{/if}
			<label class="field"><span>{data.report === 'income' ? 'To' : 'As at'}</span><input type="date" name="to" value={data.to} /></label>
			<button class="btn">Update</button>
			<button type="button" class="btn primary" onclick={() => print()}>Print / save PDF</button>
		</form>
	</div>
	<div class="tabs no-print">
		{#each reports as [k, t] (k)}<a href="?report={k}&from={data.from}&to={data.to}" class:on={data.report === k}>{t}</a>{/each}
	</div>

	<section class="card flush">
		<div class="card-head">
			<div><h2>{title}</h2><p class="muted small">{SITE.legalName}</p></div>
			<span class="small">{data.report === 'income' ? `${fmtDate(data.from)} – ${fmtDate(data.to)}` : `As at ${fmtDate(data.to)}`}</span>
		</div>
		<div class="table-wrap">
			{#if data.report === 'trial'}
				<table class="data">
					<thead><tr><th>Account</th><th class="num">Debit</th><th class="num">Credit</th></tr></thead>
					<tbody>
						{#each data.trial as a (a.code)}<tr><td><span class="mono muted">{a.code}</span> {a.name}</td><td class="num">{a.dr ? naira(a.dr) : ''}</td><td class="num">{a.cr ? naira(a.cr) : ''}</td></tr>{/each}
					</tbody>
					<tfoot><tr><td>Total {#if tb.dr === tb.cr}<span class="badge green">Balanced</span>{:else}<span class="badge red">Out of balance</span>{/if}</td><td class="num">{naira(tb.dr)}</td><td class="num">{naira(tb.cr)}</td></tr></tfoot>
				</table>
			{:else if data.report === 'income'}
				<table class="data">
					{@render section('Income', data.income, 'Total income')}
					{@render section('Expenses', data.expenses, 'Total expenses')}
					<tfoot><tr><td>{surplus >= 0 ? 'Surplus' : 'Deficit'} for the period</td><td class="num" class:neg={surplus < 0}>{naira(surplus)}</td></tr></tfoot>
				</table>
			{:else}
				<table class="data">
					{@render section('Assets', data.balance.assets, 'Total assets')}
					{@render section('Liabilities (owed to members)', data.balance.liabilities, 'Total liabilities')}
					{@render section('Equity', data.balance.equity, 'Total equity')}
					<tfoot>
						<tr><td>Liabilities + equity {#if total(data.balance.assets) === total(data.balance.liabilities) + total(data.balance.equity)}<span class="badge green">Balances</span>{:else}<span class="badge red">Doesn’t balance</span>{/if}</td><td class="num">{naira(total(data.balance.liabilities) + total(data.balance.equity))}</td></tr>
					</tfoot>
				</table>
			{/if}
		</div>
	</section>
</div>
