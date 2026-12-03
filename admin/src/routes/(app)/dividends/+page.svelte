<script lang="ts">
	import { enhance } from '$app/forms';
	import { fmtDate, fmtDateTime, naira, percent } from '#lib/backoffice.ts';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	type Line = { memberId: number; member_no: string; name: string; email: string; shares: number; gross: number; wht: number; net: number };
	type Terms = { label: string; asOf: string; paidOn: string; basis: 'rate' | 'pool'; rateBp: number; pool: number; whtBp: number; paidVia: string };
	const preview = $derived(
		form && 'lines' in form ? (form as unknown as { terms: Terms; lines: Line[]; surplus: { from: string; to: string; amount: number } }) : null
	);
	const done = $derived(form && form.action === 'dividends.run' && 'members' in form ? (form as unknown as { label: string; members: number; gross: number; wht: number; net: number }) : null);
	const totals = $derived(
		preview
			? preview.lines.reduce((s, l) => ({ shares: s.shares + l.shares, gross: s.gross + l.gross, wht: s.wht + l.wht, net: s.net + l.net }), { shares: 0, gross: 0, wht: 0, net: 0 })
			: null
	);

	let basis = $state<'rate' | 'pool'>('rate');
	let dirty = $state(false);
	let busy = $state(false);
	const t = $derived(preview?.terms);
	const viaName = (code: string) => (code === '2000' ? 'members’ savings' : (data.cash.find((c) => c.code === code)?.name ?? code));
</script>

<svelte:head><title>Dividends | FinGlobe back office</title></svelte:head>

<div class="stack">
	<div class="page-head">
		<div>
			<h1>Dividends</h1>
			<p class="muted small">
				Share the year’s surplus with Cooperators in proportion to the shares each held, as agreed at the AGM. Each member gets their own voucher, and
				the whole run is saved together or not at all.
			</p>
		</div>
	</div>

	{#if done}
		<div class="alert ok" role="status">
			Paid dividends for {done.label} to {done.members} member{done.members === 1 ? '' : 's'}: {naira(done.gross)}{done.wht ? `, less ${naira(done.wht)} withholding tax` : ''}.
			<a href="/books?type=dividend">See the vouchers</a>
		</div>
	{/if}
	{#if form?.message}<div class="alert" role="alert">{form.message}</div>{/if}

	<form
		method="POST"
		action="?/preview"
		class="stack"
		oninput={() => (dirty = true)}
		use:enhance={() => {
			busy = true;
			return async ({ update }) => {
				// Keep the terms on screen (a reset would also clear the rate/fixed-sum choice).
				await update({ reset: false });
				busy = false;
				dirty = false;
			};
		}}
	>
		<section class="card">
			<h2>Terms</h2>
			<p class="muted small">Surplus for {data.defaults.label}: <b>{naira(data.surplus)}</b> (income less expenses, 1 Jan – 31 Dec). Check the AGM resolution before paying.</p>
			<div class="form-grid">
				<label class="field"><span>Name of this run</span><input name="label" value={t?.label ?? data.defaults.label} required maxlength="80" /><span class="hint">Each name can only be paid once.</span></label>
				<label class="field"><span>Shares held on</span><input type="date" name="as_of" value={t?.asOf ?? data.defaults.asOf} max={data.today} required /></label>
				<label class="field"><span>Payment date</span><input type="date" name="paid_on" value={t?.paidOn ?? data.today} max={data.today} required /></label>
			</div>
			<fieldset class="basis">
				<legend>How much</legend>
				<label class="check"><input type="radio" name="basis" value="rate" bind:group={basis} /> A rate on shares</label>
				<label class="check"><input type="radio" name="basis" value="pool" bind:group={basis} /> A fixed sum, shared out</label>
			</fieldset>
			<div class="form-grid">
				{#if basis === 'rate'}
					<label class="field"><span>Dividend rate (% of shares)</span><input name="rate" inputmode="decimal" value={t?.basis === 'rate' ? t.rateBp / 100 : ''} required placeholder="e.g. 8" /></label>
				{:else}
					<label class="field"><span>Amount to share out (₦)</span><input name="pool" inputmode="decimal" value={t?.basis === 'pool' ? t.pool / 100 : ''} required placeholder="e.g. 1,500,000" /></label>
				{/if}
				<label class="field"><span>Withholding tax (%)</span><input name="wht" inputmode="decimal" value={t ? t.whtBp / 100 : '10'} /><span class="hint">Held back and owed to the tax authority. Use 0 if exempt.</span></label>
				<label class="field"
					><span>Pay to</span>
					<select name="paid_via">
						<option value="2000" selected={!t || t.paidVia === '2000'}>Credit each member’s savings</option>
						{#each data.cash as c (c.code)}<option value={c.code} selected={t?.paidVia === c.code}>Pay out from {c.name}</option>{/each}
					</select>
				</label>
			</div>
			<div><button class="btn" disabled={busy}>{busy ? 'Working…' : 'Work out dividends'}</button></div>
		</section>

		{#if preview && totals}
			<section class="card flush">
				<div class="card-head">
					<h2>{preview.lines.length} Cooperator{preview.lines.length === 1 ? '' : 's'} · shares held on {fmtDate(preview.terms.asOf)}</h2>
					<span class="small">
						{preview.terms.basis === 'rate' ? `${percent(preview.terms.rateBp)} on shares` : `${naira(preview.terms.pool)} shared out`}
						{preview.terms.whtBp ? ` · ${percent(preview.terms.whtBp)} withholding tax` : ''} · to {viaName(preview.terms.paidVia)}
					</span>
				</div>
				{#if preview.lines.length}
					<div class="table-wrap">
						<table class="data">
							<thead><tr><th>Member</th><th class="num">Shares</th><th class="num">Dividend</th><th class="num">Tax withheld</th><th class="num">Net</th></tr></thead>
							<tbody>
								{#each preview.lines as l (l.memberId)}
									<tr>
										<td><a href="/members/{l.memberId}">{l.name}</a> <span class="mono muted small">{l.member_no}</span></td>
										<td class="num">{naira(l.shares)}</td>
										<td class="num">{naira(l.gross)}</td>
										<td class="num">{l.wht ? naira(l.wht) : '—'}</td>
										<td class="num">{naira(l.net)}</td>
									</tr>
								{/each}
							</tbody>
							<tfoot><tr><td>Total</td><td class="num">{naira(totals.shares)}</td><td class="num">{naira(totals.gross)}</td><td class="num">{naira(totals.wht)}</td><td class="num">{naira(totals.net)}</td></tr></tfoot>
						</table>
					</div>
					<div class="pay">
						<p class="small">
							Surplus from {fmtDate(preview.surplus.from)} to {fmtDate(preview.surplus.to)}: <b>{naira(preview.surplus.amount)}</b>.
						</p>
						{#if totals.gross > preview.surplus.amount}
							<p class="alert small">The dividends are more than that surplus. Make sure the AGM approved paying from reserves.</p>
						{/if}
						{#if dirty}<p class="alert info small">You’ve changed the terms. Work out the dividends again before paying.</p>{/if}
						<button class="btn primary" formaction="?/run" disabled={busy || dirty}>
							Pay {naira(totals.gross)} to {preview.lines.length} member{preview.lines.length === 1 ? '' : 's'}
						</button>
					</div>
				{:else}
					<p class="empty">No Cooperator held shares on {fmtDate(preview.terms.asOf)}.</p>
				{/if}
			</section>
		{/if}
	</form>

	{#if data.runs.length}
		<section class="card flush">
			<div class="card-head"><h2>Past dividend runs</h2></div>
			<div class="table-wrap">
				<table class="data">
					<thead><tr><th>Run</th><th>Shares on</th><th>Paid</th><th>Basis</th><th class="num">Members</th><th class="num">Dividend</th><th class="num">Tax withheld</th><th>Paid to</th><th>By</th></tr></thead>
					<tbody>
						{#each data.runs as r (r.id)}
							<tr>
								<td>{r.label}</td>
								<td>{fmtDate(r.as_of)}</td>
								<td>{fmtDate(r.paid_on)}</td>
								<td class="small">{r.basis === 'rate' ? `${percent(r.rate_bp ?? 0)} on shares` : `${naira(r.pool ?? 0)} shared`}</td>
								<td class="num">{r.members}</td>
								<td class="num">{naira(r.gross)}</td>
								<td class="num">{naira(r.wht)}</td>
								<td class="small">{viaName(r.paid_via)}</td>
								<td class="small">{r.email}<br /><span class="muted">{fmtDateTime(r.created_at)}</span></td>
							</tr>
						{/each}
					</tbody>
				</table>
			</div>
		</section>
	{/if}
</div>

<style>
	.basis {
		border: 0;
		padding: 0;
		margin: 14px 0;
		display: flex;
		gap: 20px;
		flex-wrap: wrap;
	}
	.basis legend {
		font-size: 13px;
		font-weight: 600;
		margin-bottom: 6px;
	}
	.pay {
		padding: 16px 20px;
		display: flex;
		flex-direction: column;
		align-items: flex-start;
		gap: 10px;
	}
</style>
