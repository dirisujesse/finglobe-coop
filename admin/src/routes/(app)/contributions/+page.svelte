<script lang="ts">
	import { enhance } from '$app/forms';
	import { untrack } from 'svelte';
	import { naira, parseNaira } from '@finglobe/shared/money.ts';
	import { fmtDate } from '#lib/backoffice.ts';
	import { inChunks, postAction } from '#lib/bulk.ts';
	import EmptyState from '#lib/components/EmptyState.svelte';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	type M = (typeof data.members)[number];
	const expected = (m: M) => (m.paid === 0 && m.monthly_savings > 0 ? String(m.monthly_savings / 100) : '');
	const fresh = (members: M[]) => Object.fromEntries(members.map((m) => [m.id, expected(m)]));
	let amounts = $state<Record<number, string>>(untrack(() => fresh(data.members)));
	// Start again from the expected amounts whenever the list changes (new date, or after recording).
	let seen = untrack(() => data.members);
	$effect.pre(() => {
		if (data.members !== seen) {
			seen = data.members;
			amounts = fresh(data.members);
		}
	});

	let hidePaid = $state(false);
	let busy = $state(false);
	let emailing = $state<{ done: number; total: number; failed: string[] } | null>(null);

	const entered = $derived(
		data.members
			.map((m) => ({ m, raw: amounts[m.id] ?? '' }))
			.filter((r) => r.raw.trim())
			.map((r) => ({ ...r, amount: parseNaira(r.raw) }))
	);
	const invalid = $derived(entered.filter((r) => r.amount === null || r.amount <= 0).length);
	const total = $derived(entered.reduce((s, r) => s + (r.amount ?? 0), 0));
	const paidCount = $derived(data.members.filter((m) => m.paid > 0).length);
	const withEmail = $derived(entered.filter((r) => r.m.email).length);

	const result = $derived(form && 'count' in form ? (form as unknown as { count: number; total: number; first: number; last: number; date: string }) : null);
	const fillExpected = () => (amounts = fresh(data.members));
	const clearAll = () => (amounts = Object.fromEntries(data.members.map((m) => [m.id, ''])));
</script>

<svelte:head><title>Monthly contributions | FinGlobe back office</title></svelte:head>

<div class="stack">
	<div class="page-head">
		<div>
			<h1>Monthly contributions</h1>
			<p class="muted small">Record everyone’s savings for the month in one go. Each member gets their own voucher; they’re all saved together, or none are.</p>
		</div>
		<form method="GET" class="filters">
			<label class="field"><span>Date received</span><input type="date" name="date" value={data.date} max={data.today} /></label>
			<button class="btn">Change</button>
		</form>
	</div>

	{#if result}
		<div class="alert ok" role="status">
			Recorded {result.count} contribution{result.count === 1 ? '' : 's'} totalling {naira(result.total)} on {fmtDate(result.date)}:
			{#if result.first === result.last}voucher <a href="/books/{result.first}">#{result.first}</a>{:else}vouchers <a href="/books/{result.first}">#{result.first}</a> to <a href="/books/{result.last}">#{result.last}</a>{/if}.
		</div>
	{/if}
	{#if emailing}
		<div class="alert {emailing.done < emailing.total ? 'info' : emailing.failed.length ? '' : 'ok'}" role="status">
			{#if emailing.done < emailing.total}
				Emailing receipts… {emailing.done} of {emailing.total}
				<progress max={emailing.total} value={emailing.done}></progress>
			{:else}
				Receipts emailed: {emailing.total - emailing.failed.length} of {emailing.total}.
				{#if emailing.failed.length}<ul>{#each emailing.failed as f (f)}<li>{f}</li>{/each}</ul>{/if}
			{/if}
		</div>
	{/if}
	{#if form?.message}<div class="alert" role="alert">{form.message}</div>{/if}

	{#if !data.members.length}
		<EmptyState icon="users" title="No active members yet">
			Add members, or <a href="/import">import them</a>, and their monthly contributions will appear here.
		</EmptyState>
	{:else}
		<form
			method="POST"
			action="?/record&date={data.date}"
			use:enhance={() => {
				busy = true;
				emailing = null;
				return async ({ result: res, update }) => {
					await update({ reset: false });
					busy = false;
					if (res.type !== 'success') return;
					const ids = ((res.data as { toEmail?: number[] }).toEmail ?? []).map(String);
					if (!ids.length) return;
					emailing = { done: 0, total: ids.length, failed: [] };
					const failed = await inChunks(
						ids,
						10,
						async (chunk) => {
							const r = await postAction('?/email_receipts', { voucher: chunk });
							if (r.type === 'success') return { failed: (r.data as { failed: string[] }).failed };
							return { failed: [`${chunk.length} receipt${chunk.length > 1 ? 's' : ''} could not be sent.`] };
						},
						(done) => (emailing = { ...emailing!, done })
					);
					emailing = { done: ids.length, total: ids.length, failed };
				};
			}}
		>
			<input type="hidden" name="date" value={data.date} />
			<section class="card flush">
				<div class="card-head">
					<h2>{data.month}</h2>
					<div class="tools">
						<span class="muted small">{paidCount} of {data.members.length} already paid this month</span>
						<label class="check small"><input type="checkbox" bind:checked={hidePaid} /> Hide members who have paid</label>
						<button type="button" class="btn small" onclick={fillExpected}>Fill agreed amounts</button>
						<button type="button" class="btn small" onclick={clearAll}>Clear all</button>
					</div>
				</div>
				<div class="table-wrap">
					<table class="data">
						<thead>
							<tr><th>Member</th><th>Category</th><th class="num">Agreed monthly</th><th class="num">Paid in {data.month.split(' ')[0]}</th><th class="num">Amount now (₦)</th></tr>
						</thead>
						<tbody>
							{#each data.members as m (m.id)}
								<tr hidden={hidePaid && m.paid > 0 && !amounts[m.id]}>
									<td>
										<a href="/members/{m.id}">{m.first_name} {m.surname}</a>
										<span class="mono muted small">{m.member_no}</span>
									</td>
									<td class="small">{m.category}</td>
									<td class="num">{m.monthly_savings ? naira(m.monthly_savings) : '—'}</td>
									<td class="num">{#if m.paid > 0}<span class="badge green">{naira(m.paid)}</span>{:else}<span class="muted">—</span>{/if}</td>
									<td class="num">
										<input type="hidden" name="member_id" value={m.id} />
										<input
											class="amount"
											name="amount"
											inputmode="decimal"
											aria-label="Amount for {m.first_name} {m.surname}"
											bind:value={amounts[m.id]}
											class:bad={amounts[m.id]?.trim() && (parseNaira(amounts[m.id]) ?? 0) <= 0}
										/>
									</td>
								</tr>
							{/each}
						</tbody>
					</table>
				</div>
			</section>

			<section class="card submit">
				<div class="form-grid">
					<label class="field"
						><span>Received into</span>
						<select name="via">{#each data.cash as c (c.code)}<option value={c.code} selected={c.code === '1010'}>{c.name}</option>{/each}</select>
					</label>
					<label class="field"><span>Description</span><input name="memo" maxlength="300" placeholder="Monthly savings, {data.month}" /></label>
					<label class="field"><span>Reference <span class="hint">(optional)</span></span><input name="reference" maxlength="120" placeholder="e.g. bank statement ref" /></label>
				</div>
				<label class="check"><input type="checkbox" name="email_receipts" checked /> Email a receipt to each member with an email address ({withEmail} of {entered.length})</label>
				<div class="go">
					<button class="btn primary" disabled={busy || !entered.length || invalid > 0}>
						{busy ? 'Saving…' : `Record ${entered.length} contribution${entered.length === 1 ? '' : 's'} · ${naira(total)}`}
					</button>
					{#if invalid}<span class="neg small">{invalid} amount{invalid > 1 ? 's are' : ' is'} not valid.</span>{/if}
					<span class="muted small">Dated {fmtDate(data.date)}.</span>
				</div>
			</section>
		</form>
	{/if}
</div>

<style>
	.tools {
		display: flex;
		align-items: center;
		gap: 12px;
		flex-wrap: wrap;
	}
	.amount {
		width: 130px;
		text-align: right;
		font-variant-numeric: tabular-nums;
	}
	.amount.bad {
		border-color: var(--red);
	}
	.submit {
		position: sticky;
		bottom: 0;
		z-index: 5;
		display: flex;
		flex-direction: column;
		gap: 14px;
		margin-top: 16px;
		box-shadow: 0 -6px 20px rgba(14, 27, 61, 0.06);
	}
	.go {
		display: flex;
		align-items: center;
		gap: 14px;
		flex-wrap: wrap;
	}
	progress {
		width: 160px;
		vertical-align: middle;
		margin-left: 8px;
	}
	.alert ul {
		margin: 6px 0 0;
		padding-left: 18px;
	}
</style>
