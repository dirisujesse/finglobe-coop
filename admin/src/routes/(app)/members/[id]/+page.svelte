<script lang="ts">
	import Recorded from '#lib/components/Recorded.svelte';
	import EmailReceipt from '#lib/components/EmailReceipt.svelte';
	import { enhance } from '$app/forms';
	import { page } from '$app/state';
	import { ENTRY_LABELS, badge, fmtDate, fullName, label, naira, percent } from '#lib/backoffice.ts';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
	const m = $derived(data.member);
	const p = $derived(data.position);
	const coop = $derived(m.category === 'Cooperator');

	type Tab = 'savings_deposit' | 'savings_withdrawal' | 'share_purchase' | 'share_redemption' | 'fee' | 'investment' | 'loan';
	const tabs = $derived<[Tab, string][]>([
		['savings_deposit', 'Savings deposit'],
		['savings_withdrawal', 'Withdrawal'],
		...(coop ? ([['share_purchase', 'Buy shares'], ['share_redemption', 'Redeem shares']] as [Tab, string][]) : []),
		['fee', 'Fee'],
		['investment', 'New investment'],
		['loan', data.settings.requireLoanApproval ? 'Request a loan' : 'New loan']
	]);
	// The tab lives in the URL so it works even before the page's JavaScript has loaded:
	// the form shown is always the transaction that gets recorded.
	const tab = $derived<Tab>(tabs.some(([k]) => k === page.url.searchParams.get('tab')) ? (page.url.searchParams.get('tab') as Tab) : 'savings_deposit');
	let busy = $state(false);
	const requesting = $derived(tab === 'loan' && data.settings.requireLoanApproval);
	const welcome = $derived(page.url.searchParams.has('welcome'));
</script>

<svelte:head><title>{fullName(m)} | Members | FinGlobe back office</title></svelte:head>

{#snippet common(amountLabel: string, amountHint = '')}
	<label class="field"><span>{amountLabel} (₦) {#if amountHint}<span class="hint">{amountHint}</span>{/if}</span><input name="amount" inputmode="decimal" required placeholder="0.00" /></label>
	<label class="field"><span>{tab.includes('withdrawal') || tab.includes('redemption') || tab === 'loan' ? 'Paid from' : 'Received into'}</span>
		<select name="via" required>
			{#each data.cash as c (c.code)}<option value={c.code} selected={c.code === '1010'}>{c.name}</option>{/each}
		</select>
	</label>
	<label class="field"><span>Date</span><input type="date" name="date" value={data.today} max={data.today} required /></label>
	<label class="field"><span>Reference <span class="hint">(teller / transfer no.)</span></span><input name="reference" maxlength="120" /></label>
{/snippet}

<div class="stack">
	<div class="page-head">
		<div>
			<div class="crumbs"><a href="/members">Members</a> / <span class="mono">{m.member_no}</span></div>
			<h1>{fullName(m)}</h1>
			<p class="muted">{m.category} · joined {fmtDate(m.joined_on)} · <span class={badge(m.status)}>{m.status}</span>{#if m.application_ref} · from application <a class="mono" href="/applications/{m.application_ref}">{m.application_ref}</a>{/if}</p>
		</div>
		<div class="actions">
			<a class="btn" href="/members/{m.id}/statement">Statement</a>
			{#if data.canRecord}<a class="btn" href="/members/{m.id}/edit">Edit details</a>{/if}
		</div>
	</div>

	{#if welcome}<div class="alert ok">Application approved. {m.first_name} is now member {m.member_no}. Record their first payments below.</div>{/if}

	<div class="stats">
		<div class="stat"><span class="label">Savings</span><span class="value">{naira(p.savings)}</span>{#if m.monthly_savings}<span class="sub">Agreed {naira(m.monthly_savings)}/month</span>{/if}</div>
		{#if coop || p.shares}<div class="stat"><span class="label">Shares</span><span class="value">{naira(p.shares)}</span></div>{/if}
		<div class="stat"><span class="label">Investments</span><span class="value">{naira(p.investments)}</span></div>
		<div class="stat"><span class="label">Loans owed (principal)</span><span class="value">{naira(p.loans)}</span></div>
		{#if data.arrears}
			<a class="stat" href="/arrears">
				<span class="label">Savings arrears</span>
				<span class="value" class:neg={data.arrears.arrears > 0}>{naira(data.arrears.arrears)}</span>
				<span class="sub">{data.arrears.arrears ? `${data.arrears.monthsBehind} month${data.arrears.monthsBehind === 1 ? '' : 's'} behind` : 'Up to date'}</span>
			</a>
		{/if}
		<div class="stat"><span class="label">Can still borrow</span><span class="value">{naira(data.capacity.available)}</span><span class="sub">{data.settings.loanLimitPercent}% of savings + shares, less loans owed</span></div>
	</div>

	{#if data.canRecord && m.status === 'active'}
		<section class="card no-print">
			<div class="card-head"><h2>Record a transaction</h2></div>
			<div class="tabs">
				{#each tabs as [key, text] (key)}<a href="?tab={key}" class:on={tab === key} data-sveltekit-reset="false" data-sveltekit-replacestate>{text}</a>{/each}
			</div>
			{#if form?.message}<div class="alert" role="alert">{form.message}</div>{/if}
			<Recorded {form} />
			{#if form && 'requestId' in form}
				<div class="alert ok" role="status">
					Loan request <a href="/loan-requests/{form.requestId}">#{form.requestId}</a> recorded. An administrator will review it before the money is paid out.
				</div>
			{/if}
			<form
				method="POST"
				action="?/{requesting ? 'loan_request' : tab}&tab={tab}"
				class="form"
				use:enhance={() => {
					busy = true;
					return async ({ update, result }) => {
						await update({ reset: result.type === 'success' });
						busy = false;
					};
				}}
			>
				{#key tab}
					<div class="form-grid">
						{#if tab === 'savings_deposit'}
							{@render common('Amount', m.monthly_savings ? `agreed ${naira(m.monthly_savings)}/month` : '')}
						{:else if tab === 'savings_withdrawal'}
							{@render common('Amount', `balance ${naira(p.savings)}`)}
						{:else if tab === 'share_purchase'}
							{@render common('Amount')}
						{:else if tab === 'share_redemption'}
							{@render common('Amount', `holding ${naira(p.shares)}`)}
						{:else if tab === 'fee'}
							<label class="field"><span>Fee type</span>
								<select name="income_account">{#each data.income as a (a.code)}<option value={a.code}>{a.name}</option>{/each}</select>
							</label>
							{@render common('Amount', `registration fee is ${naira(data.settings.registrationFee)}`)}
						{:else if tab === 'investment'}
							{@render common('Principal')}
							<label class="field"><span>Tenure</span><select name="tenure">{#each [3, 6, 12] as t (t)}<option value={t} selected={t === 12}>{t} months</option>{/each}</select></label>
							<label class="field"><span>Rate (% p.a.)</span><input name="rate" inputmode="decimal" value={data.settings.investmentRateBp / 100} required /></label>
							<label class="field"><span>Liquidation preference</span>
								<select name="preference">{#each ['At maturity', 'Periodically, by agreement', 'Roll over principal & interest'] as o (o)}<option>{o}</option>{/each}</select>
							</label>
						{:else if requesting}
							{#if data.openRequest}
								<p class="alert info" style="grid-column: 1 / -1">
									{m.first_name} already has a loan request ({data.openRequest.status}) for {naira(data.openRequest.amount)}:
									<a href="/loan-requests/{data.openRequest.id}">request #{data.openRequest.id}</a>.
								</p>
							{/if}
							<label class="field"><span>Amount requested (₦) <span class="hint">can borrow up to {naira(data.capacity.available)}</span></span><input name="amount" inputmode="decimal" required placeholder="0.00" /></label>
							<label class="field"><span>Tenure (months)</span><input name="tenure" type="number" min="1" max="60" value="12" required /></label>
							<label class="field"><span>Flat rate (% p.a.)</span><input name="rate" inputmode="decimal" value={data.settings.loanRateBp / 100} required /></label>
							<label class="field"><span>Purpose</span><input name="purpose" maxlength="200" /></label>
						{:else if tab === 'loan'}
							{@render common('Principal', `up to ${naira(data.capacity.available)}`)}
							<label class="field"><span>Tenure (months)</span><input name="tenure" type="number" min="1" max="60" value="12" required /></label>
							<label class="field"><span>Flat rate (% p.a.)</span><input name="rate" inputmode="decimal" value={data.settings.loanRateBp / 100} required /></label>
							<label class="field"><span>Purpose</span><input name="purpose" maxlength="200" /></label>
						{/if}
					</div>
					{#if !requesting}<label class="field"><span>Note <span class="hint">(optional)</span></span><input name="memo" maxlength="300" /></label>{/if}
				{/key}
				{#if !requesting}<EmailReceipt email={m.email} />{/if}
				<div><button class="btn primary" disabled={busy}>{busy ? 'Saving…' : requesting ? 'Record loan request' : `Record ${tabs.find(([k]) => k === tab)?.[1].toLowerCase()}`}</button></div>
			</form>
		</section>
	{/if}

	<div class="cols">
		<section class="card flush">
			<div class="card-head"><h2>Investments</h2></div>
			{#if data.investments.length}
				<div class="table-wrap">
					<table class="data">
						<thead><tr><th>Principal</th><th>Term</th><th>Matures</th><th>Status</th></tr></thead>
						<tbody>
							{#each data.investments as i (i.id)}
								<tr>
									<td><a href="/investments/{i.id}">{naira(i.principal)}</a></td>
									<td>{i.tenure_months} mo @ {percent(i.rate_bp)}</td>
									<td>{fmtDate(i.maturity_date)}</td>
									<td><span class={badge(i.status)}>{label(i.status)}</span></td>
								</tr>
							{/each}
						</tbody>
					</table>
				</div>
			{:else}<p class="empty">No investments.</p>{/if}
		</section>
		<section class="card flush">
			<div class="card-head"><h2>Loans</h2></div>
			{#if data.loans.length}
				<div class="table-wrap">
					<table class="data">
						<thead><tr><th>Principal</th><th>Disbursed</th><th class="num">Outstanding</th><th>Status</th></tr></thead>
						<tbody>
							{#each data.loans as l (l.id)}
								<tr>
									<td><a href="/loans/{l.id}">{naira(l.principal)}</a><div class="muted small">{l.tenure_months} mo @ {percent(l.rate_bp)} flat</div></td>
									<td>{fmtDate(l.disbursed_on)}</td>
									<td class="num">{naira(l.outstanding)}{#if l.arrears}<div class="neg small">{naira(l.arrears)} in arrears</div>{/if}</td>
									<td><span class={badge(l.status)}>{l.status}</span></td>
								</tr>
							{/each}
						</tbody>
					</table>
				</div>
			{:else}<p class="empty">No loans.</p>{/if}
		</section>
	</div>

	<section class="card flush">
		<div class="card-head"><h2>Recent activity</h2><a class="small" href="/members/{m.id}/statement">Full statement</a></div>
		{#if data.activity.length}
			<div class="table-wrap">
				<table class="data">
					<thead><tr><th>Voucher</th><th>Date</th><th>Type</th><th>Details</th><th class="num">Amount</th></tr></thead>
					<tbody>
						{#each data.activity as a (a.id)}
							<tr class:struck={a.reversed_by}>
								<td><a href="/books/{a.id}" class="mono">#{a.id}</a></td>
								<td>{fmtDate(a.entry_date)}</td>
								<td>{ENTRY_LABELS[a.type] ?? a.type}</td>
								<td class="muted">{a.memo}{a.reference ? ` · ref ${a.reference}` : ''}</td>
								<td class="num">{naira(a.amount)}</td>
							</tr>
						{/each}
					</tbody>
				</table>
			</div>
		{:else}<p class="empty">No transactions yet.</p>{/if}
	</section>

	<div class="cols">
		<section class="card">
			<h2>Contact</h2>
			<dl class="kv">
				<dt>Phone</dt><dd>{m.phone}{m.other_phone ? ` · ${m.other_phone}` : ''}</dd>
				<dt>Email</dt><dd>{m.email || '—'}{#if m.email && data.canRecord} · <a href="/mail/new?member={m.id}" class="no-print">Send an email</a>{/if}</dd>
				<dt>Address</dt><dd>{m.address || '—'}</dd>
			</dl>
			{#if data.mail.length}
				<h3 class="mail-h">Email conversations</h3>
				<ul class="mail-list">
					{#each data.mail as t (t.id)}
						<li><a href="/mail/{t.id}">{t.subject || '(no subject)'}</a> <span class="small muted">{fmtDate(t.last_message_at)} · {t.mailbox_address} · {t.status === 'pending' ? 'waiting on them' : t.status}</span></li>
					{/each}
				</ul>
			{/if}
		</section>
		<section class="card">
			<h2>Payout bank account</h2>
			<dl class="kv">
				<dt>Bank</dt><dd>{m.bank_name || '—'}</dd>
				<dt>Account</dt><dd class="mono">{m.account_number || '—'}</dd>
				<dt>Name</dt><dd>{m.account_name || '—'}</dd>
			</dl>
		</section>
		<section class="card">
			<h2>Next of kin</h2>
			<dl class="kv">
				<dt>Name</dt><dd>{m.nok_name || '—'}{m.nok_relationship ? ` (${m.nok_relationship})` : ''}</dd>
				<dt>Phone</dt><dd>{m.nok_phone || '—'}</dd>
				<dt>Address</dt><dd>{m.nok_address || '—'}</dd>
			</dl>
		</section>
		{#if data.canRecord}
			<section class="card no-print">
				<h2>Membership status</h2>
				{#if m.notes}<p class="small">{m.notes}</p>{/if}
				<form method="POST" action="?/status" class="filters" use:enhance>
					<label class="field"><span>Status</span>
						<select name="status">{#each ['active', 'suspended', 'exited'] as s (s)}<option value={s} selected={m.status === s}>{s}</option>{/each}</select>
					</label>
					<button class="btn">Update</button>
				</form>
			</section>
		{/if}
	</div>
</div>

<style>
	.mail-h {
		margin: 16px 0 8px;
		font-size: 14px;
	}
	.mail-list {
		list-style: none;
		margin: 0;
		padding: 0;
		display: flex;
		flex-direction: column;
		gap: 6px;
		font-size: 14px;
	}
</style>
