<script lang="ts">
	import Recorded from '#lib/components/Recorded.svelte';
	import EmailReceipt from '#lib/components/EmailReceipt.svelte';
	import { enhance } from '$app/forms';
	import { ENTRY_LABELS, badge, fmtDate, label, naira, percent } from '#lib/backoffice.ts';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
	const i = $derived(data.inv);
	const q = $derived(data.quote);
	const matured = $derived(data.today >= i.maturity_date);
	let busy = $state(false);
	const submit = () => {
		busy = true;
		return async ({ update }: { update: () => Promise<void> }) => {
			await update();
			busy = false;
		};
	};
</script>

<svelte:head><title>Investment #{i.id} · {i.first_name} {i.surname} | FinGlobe back office</title></svelte:head>

<div class="stack">
	<div class="page-head">
		<div>
			<div class="crumbs"><a href="/investments">Investments</a> / #{i.id}</div>
			<h1>{naira(i.principal)} for <a href="/members/{i.member_id}">{i.first_name} {i.surname}</a></h1>
			<p class="muted">{i.tenure_months} months at {percent(i.rate_bp)} p.a. · {fmtDate(i.start_date)} → {fmtDate(i.maturity_date)} · {i.liquidation_preference} · <span class={badge(i.status)}>{label(i.status)}</span></p>
		</div>
		{#if i.rolled_into}<a class="btn" href="/investments/{i.rolled_into}">Rolled into #{i.rolled_into}</a>{/if}
	</div>

	<div class="stats">
		<div class="stat"><span class="label">Interest at maturity</span><span class="value">{naira(data.full)}</span><span class="sub">Payout {naira(i.principal + data.full)}</span></div>
		{#if i.status !== 'active'}<div class="stat"><span class="label">Interest paid</span><span class="value">{naira(i.interest_paid)}</span><span class="sub">Closed {fmtDate(i.closed_on)}</span></div>{/if}
	</div>

	{#if form?.message}<div class="alert" role="alert">{form.message}</div>{/if}
	{#if form && 'entryId' in form && form.action === 'investment.rollover'}
		<div class="alert ok">Rolled over as voucher <a href="/books/{form.entryId}">#{form.entryId}</a>.</div>
	{:else}
		<Recorded {form} />
	{/if}

	{#if data.canRecord && i.status === 'active'}
		<div class="cols">
			<section class="card">
				<h2>Liquidate</h2>
				<form method="GET" class="filters">
					<label class="field"><span>Quote for date</span><input type="date" name="on" value={data.quoteDate} max={data.today} min={i.start_date} /></label>
					<button class="btn small">Update quote</button>
				</form>
				<dl class="kv">
					<dt>Principal</dt><dd>{naira(i.principal)}</dd>
					{#if q.early}
						<dt>Interest accrued</dt><dd>{naira(q.accrued)}</dd>
						<dt>Early charge ({percent(data.chargeBp)} of interest)</dt><dd class="neg">{naira(-q.charge)}</dd>
					{/if}
					<dt>Interest payable</dt><dd>{naira(q.interest)}</dd>
					<dt>Total payout</dt><dd>{naira(i.principal + q.interest)}</dd>
				</dl>
				{#if q.early}<p class="alert info small">This is before maturity ({fmtDate(i.maturity_date)}), so the early-liquidation charge applies to the interest only, never the principal.</p>{/if}
				<form method="POST" action="?/liquidate" class="form" use:enhance={submit}>
					<input type="hidden" name="date" value={data.quoteDate} />
					<div class="form-grid">
						<label class="field"><span>Paid from</span><select name="via">{#each data.cash as c (c.code)}<option value={c.code} selected={c.code === '1010'}>{c.name}</option>{/each}</select></label>
						<label class="field"><span>Reference</span><input name="reference" maxlength="120" /></label>
					</div>
					<EmailReceipt email={i.email} />
					<div><button class="btn primary" disabled={busy}>Liquidate on {fmtDate(data.quoteDate)} · pay {naira(i.principal + q.interest)}</button></div>
				</form>
			</section>
			<section class="card">
				<h2>Roll over</h2>
				{#if matured}
					<p class="small">Principal and interest ({naira(i.principal + data.full)}) become a new investment. No money moves.</p>
					<form method="POST" action="?/rollover" class="form" use:enhance={submit}>
						<div class="form-grid">
							<label class="field"><span>New tenure</span><select name="tenure">{#each [3, 6, 12] as t (t)}<option value={t} selected={t === i.tenure_months}>{t} months</option>{/each}</select></label>
							<label class="field"><span>Date</span><input type="date" name="date" value={data.today} min={i.maturity_date} max={data.today} /></label>
						</div>
						<div><button class="btn" disabled={busy}>Roll over</button></div>
					</form>
				{:else}
					<p class="muted small">Available from maturity on {fmtDate(i.maturity_date)}.</p>
				{/if}
			</section>
		</div>
	{/if}

	<section class="card flush">
		<div class="card-head"><h2>Transactions</h2></div>
		<div class="table-wrap">
			<table class="data">
				<thead><tr><th>Voucher</th><th>Date</th><th>Type</th><th>Details</th></tr></thead>
				<tbody>
					{#each data.entries as e (e.id)}
						<tr class:struck={e.reversed_by}><td><a class="mono" href="/books/{e.id}">#{e.id}</a></td><td>{fmtDate(e.entry_date)}</td><td>{ENTRY_LABELS[e.type] ?? e.type}</td><td class="muted">{e.memo}</td></tr>
					{/each}
				</tbody>
			</table>
		</div>
	</section>
</div>
