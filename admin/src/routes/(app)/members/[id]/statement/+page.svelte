<script lang="ts">
	import { enhance } from '$app/forms';
	import { ENTRY_LABELS, fmtDate, fullName, naira } from '#lib/backoffice.ts';
	import { SITE } from '@finglobe/shared/site.ts';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
	const m = $derived(data.member);
	let sending = $state(false);
</script>

<svelte:head><title>Statement · {fullName(m)} | FinGlobe back office</title></svelte:head>

<div class="stack statement">
	<div class="page-head no-print">
		<div>
			<div class="crumbs"><a href="/members">Members</a> / <a href="/members/{m.id}">{m.member_no}</a></div>
			<h1>Statement</h1>
		</div>
		<form class="filters" method="GET">
			<label class="field"><span>From</span><input type="date" name="from" value={data.from} /></label>
			<label class="field"><span>To</span><input type="date" name="to" value={data.to} /></label>
			<button class="btn">Update</button>
			<button type="button" class="btn" onclick={() => print()}>Print / save PDF</button>
		</form>
	</div>
	{#if data.canEmail}
		<form
			method="POST"
			action="?/email&from={data.from}&to={data.to}"
			class="send no-print"
			use:enhance={() => {
				sending = true;
				return async ({ update }) => {
					await update({ reset: false });
					sending = false;
				};
			}}
		>
			<input type="hidden" name="from" value={data.from} />
			<input type="hidden" name="to" value={data.to} />
			{#if m.email}
				<button class="btn primary" disabled={sending}>{sending ? 'Sending…' : 'Email this statement'}</button>
				<span class="muted small">to {m.email}</span>
			{:else}
				<span class="muted small">Add an email address to <a href="/members/{m.id}/edit">{m.first_name}’s profile</a> to email statements.</span>
			{/if}
		</form>
	{/if}
	{#if form?.message}<div class="alert no-print" role="alert">{form.message}</div>{/if}
	{#if form && 'emailedTo' in form}<div class="alert ok no-print" role="status">Statement for {fmtDate(form.from)} – {fmtDate(form.to)} emailed to {form.emailedTo}.</div>{/if}

	<section class="card">
		<div class="card-head">
			<div>
				<h2>{SITE.legalName}</h2>
				<p class="muted small">{SITE.address.streetAddress}, {SITE.address.addressLocality}, {SITE.address.addressRegion} · Reg. No. {SITE.registrationNumber}</p>
			</div>
			<div class="num"><b>Member statement</b><div class="muted small">{fmtDate(data.from)} – {fmtDate(data.to)}</div></div>
		</div>
		<dl class="kv">
			<dt>Member</dt><dd>{fullName(m)} <span class="mono muted">{m.member_no}</span></dd>
			<dt>Category</dt><dd>{m.category}</dd>
			<dt>Address</dt><dd>{m.address || '—'}</dd>
		</dl>
	</section>

	{#each data.sections as s (s.account)}
		<section class="card flush">
			<div class="card-head"><h2>{s.title}</h2><span class="small">Closing balance <b>{naira(s.closing)}</b></span></div>
			<div class="table-wrap">
				<table class="data">
					<thead><tr><th>Date</th><th>Voucher</th><th>Description</th><th class="num">In / (out)</th><th class="num">Balance</th></tr></thead>
					<tbody>
						<tr><td>{fmtDate(data.from)}</td><td></td><td class="muted">Opening balance</td><td></td><td class="num">{naira(s.opening)}</td></tr>
						{#each s.rows as r, i (i)}
							<tr>
								<td>{fmtDate(r.entry_date)}</td>
								<td class="mono">#{r.entry_id}</td>
								<td>{ENTRY_LABELS[r.type] ?? r.type}{r.memo ? ` · ${r.memo}` : ''}{r.reversed_by ? ' (reversed)' : ''}</td>
								<td class="num" class:neg={r.change < 0}>{naira(r.change)}</td>
								<td class="num">{naira(r.balance)}</td>
							</tr>
						{/each}
					</tbody>
				</table>
			</div>
		</section>
	{:else}
		<p class="empty card">No balances or transactions for this member.</p>
	{/each}

	{#if data.dividends.length}
		<section class="card flush">
			<div class="card-head"><h2>Dividends</h2></div>
			<div class="table-wrap">
				<table class="data">
					<thead><tr><th>Date</th><th>Voucher</th><th>Description</th><th class="num">Dividend</th><th class="num">Tax withheld</th><th class="num">Net</th></tr></thead>
					<tbody>
						{#each data.dividends as d, i (i)}
							<tr><td>{fmtDate(d.entry_date)}</td><td class="mono">#{d.entry_id}</td><td>{d.memo}</td><td class="num">{naira(d.gross)}</td><td class="num">{d.wht ? naira(d.wht) : '—'}</td><td class="num">{naira(d.gross - d.wht)}</td></tr>
						{/each}
					</tbody>
				</table>
			</div>
		</section>
	{/if}

	{#if data.charges.length}
		<section class="card flush">
			<div class="card-head"><h2>Fees and interest paid</h2></div>
			<div class="table-wrap">
				<table class="data">
					<thead><tr><th>Date</th><th>Voucher</th><th>Description</th><th class="num">Amount</th></tr></thead>
					<tbody>
						{#each data.charges as c, i (i)}
							<tr><td>{fmtDate(c.entry_date)}</td><td class="mono">#{c.entry_id}</td><td>{c.account_name}{c.memo ? ` · ${c.memo}` : ''}</td><td class="num">{naira(c.credit - c.debit)}</td></tr>
						{/each}
					</tbody>
				</table>
			</div>
		</section>
	{/if}
	<p class="muted small">Printed {fmtDate(data.printedAt)}. Balances are as recorded in FinGlobe’s books; please report any discrepancy to {SITE.email}.</p>
</div>

<style>
	.send {
		display: flex;
		align-items: center;
		gap: 12px;
		flex-wrap: wrap;
	}
</style>
