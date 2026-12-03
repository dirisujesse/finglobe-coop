<script lang="ts">
	import { enhance } from '$app/forms';
	import { naira, parseNaira } from '@finglobe/shared/money.ts';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
	let kind = $state<'expense' | 'income'>('expense');
	const cash = $derived(data.accounts.filter((a) => a.is_cash));
	const pick = $derived(data.accounts.filter((a) => a.type === kind));

	// Manual journal lines
	let lines = $state([
		{ account: '', debit: '', credit: '' },
		{ account: '', debit: '', credit: '' }
	]);
	const sum = (k: 'debit' | 'credit') => lines.reduce((s, l) => s + (parseNaira(l[k]) ?? 0), 0);
	const balanced = $derived(sum('debit') === sum('credit') && sum('debit') > 0);
	const memberAccounts = ['1100', '2000', '2100', '3000'];
</script>

<svelte:head><title>Record income or expense | FinGlobe back office</title></svelte:head>

<div class="stack">
	<div class="page-head">
		<div><div class="crumbs"><a href="/books">Books</a></div><h1>Record income or expense</h1>
		<p class="muted small">Member savings, shares, investments, loans and fees are recorded from the member’s page instead.</p></div>
	</div>
	{#if form?.message}<div class="alert" role="alert">{form.message}</div>{/if}

	<section class="card">
		<div class="tabs">
			<button type="button" class:on={kind === 'expense'} onclick={() => (kind = 'expense')}>Expense paid</button>
			<button type="button" class:on={kind === 'income'} onclick={() => (kind = 'income')}>Other income received</button>
		</div>
		<form method="POST" action="?/cashbook" class="form" use:enhance>
			<input type="hidden" name="kind" value={kind} />
			<div class="form-grid">
				<label class="field"><span>{kind === 'expense' ? 'Expense' : 'Income'} account</span>
					<select name="account" required>{#each pick as a (a.code)}<option value={a.code}>{a.code} · {a.name}</option>{/each}</select>
				</label>
				<label class="field"><span>Amount (₦)</span><input name="amount" inputmode="decimal" required /></label>
				<label class="field"><span>{kind === 'expense' ? 'Paid from' : 'Received into'}</span>
					<select name="via">{#each cash as c (c.code)}<option value={c.code} selected={c.code === '1010'}>{c.name}</option>{/each}</select>
				</label>
				<label class="field"><span>Date</span><input type="date" name="date" value={data.today} max={data.today} /></label>
				<label class="field"><span>Reference</span><input name="reference" maxlength="120" /></label>
			</div>
			<label class="field"><span>Description</span><input name="memo" required maxlength="300" placeholder={kind === 'expense' ? 'e.g. Office rent, December' : 'e.g. Interest on treasury bills'} /></label>
			<div><button class="btn primary">Record {kind}</button></div>
		</form>
	</section>

	{#if data.canJournal}
		<section class="card">
			<details class="disclosure">
				<summary>Advanced: manual journal entry (administrators)</summary>
				<p class="muted small" style="margin-bottom: 12px">For transfers between cash and bank, opening balances, or adjustments. Debits must equal credits. Member accounts can’t be used here.</p>
				<form method="POST" action="?/journal" class="form" use:enhance>
					<div class="table-wrap">
						<table class="data">
							<thead><tr><th>Account</th><th class="num">Debit (₦)</th><th class="num">Credit (₦)</th><th></th></tr></thead>
							<tbody>
								{#each lines as line, i (i)}
									<tr>
										<td>
											<select name="line_account" bind:value={line.account}>
												<option value="">Choose…</option>
												{#each data.accounts.filter((a) => !memberAccounts.includes(a.code)) as a (a.code)}<option value={a.code}>{a.code} · {a.name}</option>{/each}
											</select>
										</td>
										<td><input name="line_debit" inputmode="decimal" bind:value={line.debit} readonly={Boolean(line.credit)} /></td>
										<td><input name="line_credit" inputmode="decimal" bind:value={line.credit} readonly={Boolean(line.debit)} /></td>
										<td>{#if lines.length > 2}<button type="button" class="linkish" onclick={() => lines.splice(i, 1)}>Remove</button>{/if}</td>
									</tr>
								{/each}
							</tbody>
							<tfoot><tr><td><button type="button" class="linkish" onclick={() => lines.push({ account: '', debit: '', credit: '' })}>+ Add line</button></td><td class="num">{naira(sum('debit'))}</td><td class="num">{naira(sum('credit'))}</td><td>{#if balanced}<span class="badge green">Balanced</span>{:else}<span class="badge red">Not balanced</span>{/if}</td></tr></tfoot>
						</table>
					</div>
					<div class="form-grid">
						<label class="field"><span>Date</span><input type="date" name="date" value={data.today} max={data.today} /></label>
						<label class="field"><span>Reference</span><input name="reference" maxlength="120" /></label>
					</div>
					<label class="field"><span>Description</span><input name="memo" required maxlength="300" /></label>
					<div><button class="btn primary" disabled={!balanced}>Post journal</button></div>
				</form>
			</details>
		</section>
	{/if}
</div>
