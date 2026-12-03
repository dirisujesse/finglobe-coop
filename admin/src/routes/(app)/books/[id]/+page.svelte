<script lang="ts">
	import { enhance } from '$app/forms';
	import { ENTRY_LABELS, fmtDate, fmtDateTime, naira } from '#lib/backoffice.ts';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
	const e = $derived(data.entry);
	const totals = $derived(data.lines.reduce((s, l) => ({ dr: s.dr + l.debit, cr: s.cr + l.credit }), { dr: 0, cr: 0 }));
</script>

<svelte:head><title>Voucher #{e.id} | FinGlobe back office</title></svelte:head>

<div class="stack">
	<div class="page-head">
		<div>
			<div class="crumbs"><a href="/books">Books</a> / Voucher #{e.id}</div>
			<h1>{ENTRY_LABELS[e.type] ?? e.type} · {naira(totals.dr)}</h1>
			<p class="muted">{fmtDate(e.entry_date)} · recorded by {e.created_by_email} on {fmtDateTime(e.created_at)}</p>
		</div>
		<div class="head-actions no-print">
			{#if data.receiptTitle}<a class="btn primary" href="/books/{e.id}/receipt">{data.receiptTitle}</a>{/if}
			<button class="btn" onclick={() => print()}>Print voucher</button>
		</div>
	</div>

	{#if e.reversed_by}<div class="alert info">This voucher was reversed by <a href="/books/{e.reversed_by}">#{e.reversed_by}</a>; it no longer affects any balance.</div>{/if}
	{#if e.reverses}<div class="alert info">This reverses voucher <a href="/books/{e.reverses}">#{e.reverses}</a>.</div>{/if}
	{#if form?.message}<div class="alert" role="alert">{form.message}</div>{/if}
	{#if form && 'entryId' in form}<div class="alert ok">Reversed by voucher <a href="/books/{form.entryId}">#{form.entryId}</a>.</div>{/if}

	<section class="card">
		<dl class="kv">
			{#if e.member_id}<dt>Member</dt><dd><a href="/members/{e.member_id}">{e.first_name} {e.surname}</a> <span class="mono muted">{e.member_no}</span></dd>{/if}
			<dt>Details</dt><dd>{e.memo || '—'}</dd>
			<dt>Reference</dt><dd>{e.reference || '—'}</dd>
		</dl>
	</section>

	<section class="card flush">
		<div class="table-wrap">
			<table class="data">
				<thead><tr><th>Account</th><th>Linked to</th><th class="num">Debit</th><th class="num">Credit</th></tr></thead>
				<tbody>
					{#each data.lines as l (l.id)}
						<tr>
							<td><span class="mono muted">{l.account}</span> {l.account_name}</td>
							<td class="small">
								{#if l.loan_id}<a href="/loans/{l.loan_id}">Loan #{l.loan_id}</a>{:else if l.investment_id}<a href="/investments/{l.investment_id}">Investment #{l.investment_id}</a>{:else if l.member_id}<a href="/members/{l.member_id}">Member</a>{/if}
							</td>
							<td class="num">{l.debit ? naira(l.debit) : ''}</td>
							<td class="num">{l.credit ? naira(l.credit) : ''}</td>
						</tr>
					{/each}
				</tbody>
				<tfoot><tr><td colspan="2">Total</td><td class="num">{naira(totals.dr)}</td><td class="num">{naira(totals.cr)}</td></tr></tfoot>
			</table>
		</div>
	</section>

	{#if data.canReverse && !e.reversed_by && e.type !== 'reversal'}
		<section class="card no-print">
			<h2>Reverse this voucher</h2>
			<p class="muted small">Posts an equal and opposite voucher and undoes its effect on any loan or investment. Use it to correct mistakes, then record the right transaction.</p>
			<form method="POST" action="?/reverse" class="form" use:enhance>
				<div class="form-grid">
					<label class="field"><span>Reversal date</span><input type="date" name="date" value={data.today} min={e.entry_date} max={data.today} /></label>
					<label class="field" style="grid-column: span 2"><span>Reason</span><input name="memo" required maxlength="300" /></label>
				</div>
				<div><button class="btn danger">Reverse voucher #{e.id}</button></div>
			</form>
		</section>
	{/if}
</div>

<style>
	.head-actions {
		display: flex;
		gap: 8px;
		flex-wrap: wrap;
	}
</style>
