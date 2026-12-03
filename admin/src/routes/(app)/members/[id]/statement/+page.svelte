<script lang="ts">
	import { ENTRY_LABELS, fmtDate, fullName, naira } from '#lib/backoffice.ts';
	import { SITE } from '@finglobe/shared/site.ts';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	const m = $derived(data.member);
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
			<button type="button" class="btn primary" onclick={() => print()}>Print / save PDF</button>
		</form>
	</div>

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
