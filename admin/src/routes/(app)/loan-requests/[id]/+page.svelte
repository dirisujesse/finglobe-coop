<script lang="ts">
	import { enhance } from '$app/forms';
	import { badge, fmtDate, fmtDateTime, label, naira, percent } from '#lib/backoffice.ts';
	import Recorded from '#lib/components/Recorded.svelte';
	import EmailReceipt from '#lib/components/EmailReceipt.svelte';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
	const r = $derived(data.req);
	const f = $derived(data.figures);
	const a = $derived(data.arrears);
	let busy = $state(false);
	const submit = () => {
		busy = true;
		return async ({ update }: { update: () => Promise<void> }) => {
			await update();
			busy = false;
		};
	};
	const DONE: Record<string, string> = {
		'loan.request.approve': 'Approved. It can now be paid out.',
		'loan.request.decline': 'Declined. The reason is kept on record.',
		'loan.request.cancel': 'Request cancelled.'
	};
</script>

<svelte:head><title>Loan request #{r.id} | FinGlobe back office</title></svelte:head>

<div class="stack">
	<div class="page-head">
		<div>
			<div class="crumbs"><a href="/loan-requests">Loan requests</a> / #{r.id}</div>
			<h1>{naira(r.amount)} for {r.first_name} {r.surname}</h1>
			<p class="muted">
				{r.tenure_months} months at {percent(r.rate_bp)} flat · requested {fmtDateTime(r.requested_at)} by {r.requested_by_email} ·
				<span class={badge(r.status)}>{label(r.status)}</span>
			</p>
		</div>
		<div class="actions"><a class="btn" href="/members/{r.member_id}">Member page</a></div>
	</div>

	{#if form?.message}<div class="alert" role="alert">{form.message}</div>{/if}
	{#if form?.ok && DONE[form.action]}<div class="alert ok" role="status">{DONE[form.action]}</div>{/if}
	<Recorded {form} />
	{#if r.status === 'disbursed' && r.loan_id}
		<div class="alert info">Paid out. <a href="/loans/{r.loan_id}">View the loan and its repayment schedule</a>.</div>
	{/if}

	<div class="cols">
		<section class="card">
			<h2>The request</h2>
			<dl class="kv">
				<dt>Member</dt><dd><a href="/members/{r.member_id}">{r.first_name} {r.surname}</a> <span class="mono muted">{r.member_no}</span> · {r.category}</dd>
				<dt>Amount</dt><dd><b>{naira(r.amount)}</b></dd>
				<dt>Interest</dt><dd>{naira(f.interest)} ({percent(r.rate_bp)} flat a year for {r.tenure_months} months)</dd>
				<dt>Total to repay</dt><dd>{naira(f.total)}</dd>
				<dt>Monthly instalment</dt><dd>{naira(f.instalment)}</dd>
				<dt>Purpose</dt><dd>{r.purpose || '—'}</dd>
				{#if r.decided_at}
					<dt>{r.status === 'cancelled' ? 'Cancelled' : 'Decided'}</dt>
					<dd>{fmtDateTime(r.decided_at)} by {r.decided_by_email}{#if r.decision_note}<br /><span class="muted">“{r.decision_note}”</span>{/if}</dd>
				{/if}
			</dl>
		</section>

		<section class="card">
			<h2>Can they afford it?</h2>
			<dl class="kv">
				<dt>Savings</dt><dd>{naira(f.capacity.savings)}</dd>
				<dt>Shares</dt><dd>{naira(f.capacity.shares)}</dd>
				<dt>Loans still owed</dt><dd>{naira(f.capacity.owed)}</dd>
				<dt>Can borrow</dt>
				<dd>
					<b>{naira(f.capacity.available)}</b>
					{#if f.withinLimit}<span class="badge green text">Within limit</span>{:else}<span class="badge red text">Over by {naira(r.amount - f.capacity.available)}</span>{/if}
				</dd>
				<dt>Savings record</dt>
				<dd>
					{#if !a}<span class="muted">No agreed monthly savings</span>
					{:else if a.arrears}<span class="badge amber text">{naira(a.arrears)} behind</span> <span class="muted small">{a.monthsBehind} month{a.monthsBehind === 1 ? '' : 's'}</span>
					{:else}<span class="badge green text">Up to date</span>{/if}
				</dd>
				<dt>Previous loans</dt>
				<dd>
					{#each f.loans as l, i (l.id)}{i ? ', ' : ''}<a href="/loans/{l.id}">{naira(l.principal)}</a> <span class="muted small">({fmtDate(l.disbursed_on)}, {l.status})</span>{:else}<span class="muted">None</span>{/each}
				</dd>
			</dl>
		</section>
	</div>

	{#if r.status === 'pending'}
		<section class="card">
			<h2>Decision</h2>
			{#if data.decider.ok}
				{#if data.decider.why}<p class="alert info small">{data.decider.why}</p>{/if}
				{#if !f.withinLimit}<p class="alert small">This is more than the member can borrow under the loan limit; it can’t be paid out unless their contributions grow first.</p>{/if}
				<form method="POST" class="form" use:enhance={submit}>
					<label class="field"><span>Note <span class="hint">(required to decline; kept on record)</span></span><textarea name="note" rows="2" maxlength="500"></textarea></label>
					<div class="row">
						<button class="btn primary" formaction="?/approve" disabled={busy}>Approve</button>
						<button class="btn danger" formaction="?/decline" disabled={busy}>Decline</button>
					</div>
				</form>
			{:else}
				<p class="muted">{data.decider.why}</p>
			{/if}
		</section>
	{/if}

	{#if r.status === 'approved' && data.canPay}
		<section class="card">
			<h2>Pay out</h2>
			<p class="small">Records the loan, starts its repayment schedule, and pays {naira(r.amount)} to {r.first_name}.</p>
			<form method="POST" action="?/pay" class="form" use:enhance={submit}>
				<div class="form-grid">
					<label class="field"><span>Paid from</span><select name="via">{#each data.cash as c (c.code)}<option value={c.code} selected={c.code === '1010'}>{c.name}</option>{/each}</select></label>
					<label class="field"><span>Date</span><input type="date" name="date" value={data.today} max={data.today} /></label>
					<label class="field"><span>Reference</span><input name="reference" maxlength="120" placeholder="Transfer reference" /></label>
				</div>
				<EmailReceipt email={r.email} />
				<div><button class="btn primary" disabled={busy}>Pay out {naira(r.amount)}</button></div>
			</form>
		</section>
	{/if}

	{#if (r.status === 'pending' || r.status === 'approved') && data.canPay}
		<section class="card">
			<details class="disclosure">
				<summary>Cancel this request</summary>
				<form method="POST" action="?/cancel" class="form" use:enhance={submit} style="margin-top: 12px">
					<label class="field"><span>Reason</span><input name="note" required maxlength="500" placeholder="e.g. Member withdrew the request" /></label>
					<div><button class="btn danger" disabled={busy}>Cancel request</button></div>
				</form>
			</details>
		</section>
	{/if}
</div>

<style>
	.actions,
	.row {
		display: flex;
		gap: 8px;
		flex-wrap: wrap;
	}
</style>
