<script lang="ts">
	import Recorded from '#lib/components/Recorded.svelte';
	import EmailReceipt from '#lib/components/EmailReceipt.svelte';
	import { enhance } from '$app/forms';
	import { ENTRY_LABELS, badge, fmtDate, naira, nairaPlain, percent } from '#lib/backoffice.ts';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
	const l = $derived(data.loan);
	let busy = $state(false);
</script>

<svelte:head><title>Loan #{l.id} · {l.first_name} {l.surname} | FinGlobe back office</title></svelte:head>

<div class="stack">
	<div class="page-head">
		<div>
			<div class="crumbs"><a href="/loans">Loans</a> / #{l.id}</div>
			<h1>{naira(l.principal)} loan to <a href="/members/{l.member_id}">{l.first_name} {l.surname}</a></h1>
			<p class="muted">{l.tenure_months} months at {percent(l.rate_bp)} flat p.a. · disbursed {fmtDate(l.disbursed_on)}{l.purpose ? ` · ${l.purpose}` : ''} · <span class={badge(l.status)}>{l.status}</span></p>
		</div>
	</div>

	<div class="stats">
		<div class="stat"><span class="label">Total repayable</span><span class="value">{naira(l.principal + l.total_interest)}</span><span class="sub">Interest {naira(l.total_interest)}</span></div>
		<div class="stat"><span class="label">Paid so far</span><span class="value">{naira(l.paid)}</span></div>
		<div class="stat"><span class="label">Outstanding</span><span class="value">{naira(l.outstanding)}</span><span class="sub">Principal {naira(l.principal_outstanding)}</span></div>
		<div class="stat"><span class="label">Arrears</span><span class="value" class:neg={l.arrears > 0}>{naira(l.arrears)}</span><span class="sub">Next due {fmtDate(l.next_due)}</span></div>
	</div>

	{#if data.canRecord && l.status === 'active'}
		<section class="card">
			<h2>Record a repayment</h2>
			{#if form?.message}<div class="alert" role="alert">{form.message}</div>{/if}
			<Recorded {form} />
			<form method="POST" action="?/repay" class="form" use:enhance={() => { busy = true; return async ({ update }) => { await update(); busy = false; }; }}>
				<div class="form-grid">
					<label class="field"><span>Amount (₦) <span class="hint">instalment {naira(l.instalment)}</span></span><input name="amount" inputmode="decimal" required placeholder={nairaPlain(Math.min(l.instalment, l.outstanding))} /></label>
					<label class="field"><span>Received into</span><select name="via">{#each data.cash as c (c.code)}<option value={c.code} selected={c.code === '1010'}>{c.name}</option>{/each}</select></label>
					<label class="field"><span>Date</span><input type="date" name="date" value={data.today} max={data.today} /></label>
					<label class="field"><span>Reference</span><input name="reference" maxlength="120" /></label>
				</div>
				<EmailReceipt email={data.memberEmail} />
				<p class="muted small">Each payment is split between principal and interest in proportion to what remains of each. Paying the full outstanding amount closes the loan.</p>
				<div><button class="btn primary" disabled={busy}>Record repayment</button></div>
			</form>
		</section>
	{/if}

	<div class="cols">
		<section class="card flush">
			<div class="card-head"><h2>Repayment schedule</h2></div>
			<div class="table-wrap">
				<table class="data">
					<thead><tr><th>#</th><th>Due</th><th class="num">Instalment</th><th class="num">Covered</th><th></th></tr></thead>
					<tbody>
						{#each data.plan as s (s.n)}
							<tr>
								<td>{s.n}</td><td>{fmtDate(s.due)}</td><td class="num">{naira(s.amount)}</td><td class="num">{naira(s.covered)}</td>
								<td><span class="badge {s.state === 'paid' ? 'green' : s.state === 'overdue' ? 'red' : s.state === 'part' ? 'amber' : ''}">{s.state}</span></td>
							</tr>
						{/each}
					</tbody>
				</table>
			</div>
		</section>
		<section class="card flush">
			<div class="card-head"><h2>Transactions</h2></div>
			<div class="table-wrap">
				<table class="data">
					<thead><tr><th>Voucher</th><th>Date</th><th>Type</th><th class="num">Principal</th><th class="num">Interest</th></tr></thead>
					<tbody>
						{#each data.payments as p (p.id)}
							<tr class:struck={p.reversed_by}>
								<td><a class="mono" href="/books/{p.id}">#{p.id}</a></td>
								<td>{fmtDate(p.entry_date)}</td>
								<td>{ENTRY_LABELS[p.type] ?? p.type}{p.reference ? ` · ${p.reference}` : ''}</td>
								<td class="num">{naira(Math.abs(p.principal))}</td>
								<td class="num">{p.interest ? naira(p.interest) : '—'}</td>
							</tr>
						{/each}
					</tbody>
				</table>
			</div>
		</section>
	</div>
</div>
