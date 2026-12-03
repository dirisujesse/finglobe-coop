<script lang="ts">
	import { enhance } from '$app/forms';
	import { naira } from '#lib/backoffice.ts';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
	const types = ['asset', 'liability', 'equity', 'income', 'expense'] as const;
</script>

<svelte:head><title>Chart of accounts | FinGlobe back office</title></svelte:head>

<div class="stack">
	<div class="page-head"><div><h1>Chart of accounts</h1><p class="muted small">Balances to date. Cash and bank accounts are the ones money can be received into or paid from.</p></div></div>
	{#if form?.message}<div class="alert" role="alert">{form.message}</div>{/if}
	<div class="cols">
		{#each types as t (t)}
			<section class="card flush">
				<div class="card-head"><h2 style="text-transform: capitalize">{t === 'liability' ? 'Liabilities' : t === 'equity' ? 'Equity' : t + 's'}</h2></div>
				<table class="data">
					<tbody>
						{#each data.accounts.filter((a) => a.type === t) as a (a.code)}
							<tr class:struck={!a.active}>
								<td><span class="mono muted">{a.code}</span> {a.name} {#if a.is_cash}<span class="badge blue">cash/bank</span>{/if}</td>
								<td class="num">{naira(a.balance)}</td>
								{#if data.canEdit}
									<td class="num">{#if !a.system}<form method="POST" action="?/toggle" use:enhance><input type="hidden" name="code" value={a.code} /><button class="linkish small">{a.active ? 'Retire' : 'Restore'}</button></form>{/if}</td>
								{/if}
							</tr>
						{/each}
					</tbody>
				</table>
			</section>
		{/each}
		{#if data.canEdit}
			<section class="card">
				<h2>Add an account</h2>
				<p class="muted small">E.g. a second bank account (asset, 1020) or a new expense heading (expense, 5300).</p>
				<form method="POST" action="?/add" class="form" use:enhance>
					<div class="form-grid">
						<label class="field"><span>Type</span><select name="type">{#each types as t (t)}<option value={t}>{t}</option>{/each}</select></label>
						<label class="field"><span>Code</span><input name="code" maxlength="4" inputmode="numeric" required class="mono" /></label>
					</div>
					<label class="field"><span>Name</span><input name="name" maxlength="80" required /></label>
					<label class="check"><input type="checkbox" name="is_cash" /> Money can be received / paid through it (cash or bank)</label>
					<div><button class="btn primary">Add account</button></div>
				</form>
			</section>
		{/if}
	</div>
</div>
