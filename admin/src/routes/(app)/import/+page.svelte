<script lang="ts">
	import { enhance } from '$app/forms';
	import { naira } from '@finglobe/shared/money.ts';
	import { fmtDate, fmtDateTime } from '#lib/backoffice.ts';
	import Icon from '#lib/components/Icon.svelte';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	type Kind = 'members' | 'investments' | 'loans';
	const TABS: [string, string][] = [
		['members', '1 · Members'],
		['investments', '2 · Investments'],
		['loans', '3 · Loans'],
		['cash', '4 · Cash & bank']
	];
	const NOUN: Record<Kind, [string, string]> = {
		members: ['member', 'members'],
		investments: ['investment', 'investments'],
		loans: ['loan', 'loans']
	};
	const ABOUT: Record<Kind, string> = {
		members:
			'One row per member, with their details and their savings and shares balances on the as-of date. Members are created as active; anyone without a member number is given the next FG number.',
		investments:
			'One row per investment that is still running. Interest keeps accruing from the start date, so liquidating or rolling it over later works as usual.',
		loans:
			'One row per loan that is not yet fully repaid. Enter the total repaid so far; it is split between principal and interest in proportion, and only the principal still owed goes into the books.'
	};

	type Row = { line: number; values: Record<string, string>; errors: string[]; parsed: Record<string, string | number> | null };
	type Col = [string, (r: Row) => string, boolean?];
	const n = (v: unknown) => (typeof v === 'number' ? naira(v) : '');
	const COLS: Record<Kind, Col[]> = {
		members: [
			['Member no', (r) => String(r.parsed?.member_no ?? r.values.member_no ?? '')],
			['Name', (r) => [r.values.surname, r.values.first_name].filter(Boolean).join(', ')],
			['Category', (r) => String(r.parsed?.category ?? r.values.category ?? '')],
			['Savings', (r) => n(r.parsed?.savings), true],
			['Shares', (r) => n(r.parsed?.shares), true]
		],
		investments: [
			['Member no', (r) => r.values.member_no ?? ''],
			['Started', (r) => r.values.start_date ?? ''],
			['Months', (r) => r.values.tenure_months ?? ''],
			['Rate', (r) => (r.parsed ? `${Number(r.parsed.rateBp) / 100}%` : r.values.rate_percent ?? '')],
			['Principal', (r) => n(r.parsed?.principal), true]
		],
		loans: [
			['Member no', (r) => r.values.member_no ?? ''],
			['Disbursed', (r) => r.values.disbursed_on ?? ''],
			['Principal', (r) => n(r.parsed?.principal), true],
			['Repaid so far', (r) => (r.parsed ? n(Number(r.parsed.principalPaid) + Number(r.parsed.interestPaid)) : ''), true],
			['Principal owed', (r) => (r.parsed ? n(Number(r.parsed.principal) - Number(r.parsed.principalPaid)) : ''), true]
		]
	};
	const TOTALS: Record<string, string> = {
		savings: 'Savings',
		shares: 'Shares',
		principal: 'Principal',
		outstanding: 'Principal still owed'
	};

	const tab = $derived(data.tab);
	const kind = $derived(tab as Kind);
	type Preview = {
		kind: Kind;
		asOf: string;
		csv: string;
		filename: string;
		error?: string;
		rows: Row[];
		valid: number;
		unknownColumns: string[];
		totals: Record<string, number>;
		importedBefore: string | null;
	};
	const preview = $derived(form && 'rows' in form && form.kind === tab ? (form as unknown as Preview) : null);
	const previewError = $derived(form && form.action === 'preview' && 'message' in form ? form.message : null);
	const done = $derived(
		form && form.action === 'import.commit' && 'imported' in form ? (form as unknown as { kind: Kind; imported: number; filename: string; asOf: string }) : null
	);
	const cashDone = $derived(
		form && form.action === 'import.opening_cash' && 'voucher' in form ? (form as unknown as { voucher: number; total: number }) : null
	);
	const failed = $derived(form && form.action !== 'preview' && 'message' in form ? form.message : null);
	const bad = $derived(preview ? preview.rows.filter((r) => r.errors.length).length : 0);
	let showOnlyProblems = $state(false);
	let busy = $state(false);

	const keepForm = () => {
		busy = true;
		return async ({ update }: { update: (o?: { reset?: boolean }) => Promise<void> }) => {
			await update({ reset: false });
			busy = false;
		};
	};
</script>

<svelte:head><title>Import data | FinGlobe back office</title></svelte:head>

<div class="stack">
	<div class="page-head">
		<div>
			<h1>Import existing records</h1>
			<p class="muted small">
				Bring in members and balances from your spreadsheets. Each file is checked row by row first, and saved completely or not at all.
			</p>
		</div>
	</div>

	{#if done}
		<div class="alert ok" role="status">
			Imported {done.imported} {NOUN[done.kind as Kind][done.imported === 1 ? 0 : 1]}{done.filename ? ` from ${done.filename}` : ''}, as of {fmtDate(done.asOf)}.
			{#if done.kind === 'members'}<a href="/members">View members</a> · <a href="?tab=investments">Next: investments</a>{:else if done.kind === 'investments'}<a href="/investments">View investments</a> · <a href="?tab=loans">Next: loans</a>{:else}<a href="/loans">View loans</a> · <a href="?tab=cash">Next: cash &amp; bank</a>{/if}
		</div>
	{/if}
	{#if cashDone}
		<div class="alert ok" role="status">
			Opening cash and bank balances of {naira(cashDone.total)} posted as voucher <a href="/books/{cashDone.voucher}">#{cashDone.voucher}</a>.
			<a href="/reports">Check the balance sheet</a>
		</div>
	{/if}
	{#if failed}<div class="alert" role="alert">{failed}</div>{/if}

	<section class="card">
		<nav class="tabs" aria-label="What to import">
			{#each TABS as [key, text] (key)}
				<a href="?tab={key}" class:on={tab === key} aria-current={tab === key ? 'page' : undefined} data-sveltekit-reset="false" data-sveltekit-replacestate>{text}</a>
			{/each}
		</nav>

		{#if tab === 'cash'}
			<div class="pane">
				<p>
					Enter the cash in hand and the bank balances on the date you start using the back office (your bank statement’s closing balance).
					Together with the imported balances, this makes the balance sheet complete; any difference is what the books treat as the cooperative’s
					own opening reserves.
				</p>
				{#if data.openingCash}
					<div class="alert info">
						Opening cash and bank balances were already posted on {fmtDate(data.openingCash.entry_date)} as voucher
						<a href="/books/{data.openingCash.id}">#{data.openingCash.id}</a>. Posting again adds to them; if they were wrong, reverse that voucher first.
					</div>
				{/if}
				<form method="POST" action="?/cash&tab=cash" class="form" use:enhance>
					<div class="form-grid">
						{#each data.cash as a (a.code)}
							<label class="field"><span>{a.name} (₦)</span><input name="amount_{a.code}" inputmode="decimal" placeholder="0.00" /></label>
						{/each}
						<label class="field"><span>Balances as of</span><input type="date" name="as_of" value={data.today} max={data.today} required /></label>
					</div>
					<div><button class="btn primary">Post opening balances</button></div>
				</form>
			</div>
		{:else}
			<div class="pane">
				<p>{ABOUT[kind]}</p>
				{#if kind !== 'members' && data.counts.members === 0}
					<div class="alert info">Import members first: each {NOUN[kind][0]} is matched to a member by member number.</div>
				{/if}
				<div class="how">
					<a class="btn" href="/import/template?kind={kind}" download><Icon name="arrow" size={16} /> Download the {NOUN[kind][0]} template</a>
					<span class="muted small">Fill it in with Excel or Google Sheets and save it as CSV. Up to {data.maxRows} rows per file.</span>
				</div>
				<details class="disclosure">
					<summary>What goes in each column</summary>
					<div class="table-wrap">
						<table class="data">
							<thead><tr><th>Column</th><th>Needed</th><th>Notes</th></tr></thead>
							<tbody>
								{#each data.columns[kind] as [col, req, note] (col)}
									<tr><td class="mono">{col}</td><td>{req ? 'Required' : 'Optional'}</td><td class="muted">{note}</td></tr>
								{/each}
							</tbody>
						</table>
					</div>
					<p class="muted small">Dates can be written 2024-03-31 or 31/03/2024. Amounts can include commas or ₦ (e.g. 250,000.00).</p>
				</details>

				<form method="POST" action="?/preview&tab={kind}" enctype="multipart/form-data" class="form" use:enhance={keepForm}>
					<input type="hidden" name="kind" value={kind} />
					<div class="form-grid">
						<label class="field"><span>CSV file</span><input type="file" name="file" accept=".csv,text/csv" required /></label>
						<label class="field"
							><span>Balances as of</span><input type="date" name="as_of" value={preview?.asOf ?? data.today} max={data.today} required />
							<span class="hint">The date the balances in the file are correct for; they are posted on this date.</span></label
						>
					</div>
					<div><button class="btn primary" disabled={busy}>{busy ? 'Checking…' : 'Check file'}</button></div>
				</form>
				{#if previewError}<div class="alert" role="alert">{previewError}</div>{/if}
			</div>
		{/if}
	</section>

	{#if preview && tab !== 'cash'}
		<section class="card flush">
			<div class="card-head">
				<h2>Check {preview.filename || 'the file'}</h2>
				{#if !preview.error}
					<span class="muted small">{preview.rows.length} rows · {preview.valid} ready{bad ? ` · ${bad} with problems` : ''}</span>
				{/if}
			</div>
			<div class="pane">
				{#if preview.error}
					<div class="alert" role="alert">{preview.error}</div>
				{:else}
					{#if preview.unknownColumns.length}
						<div class="alert info">These columns aren’t recognised and will be ignored: <span class="mono">{preview.unknownColumns.join(', ')}</span>.</div>
					{/if}
					{#if preview.importedBefore}
						<div class="alert info">A file with this name was already imported on {fmtDateTime(preview.importedBefore)}. Importing it again would add the records a second time.</div>
					{/if}
					{#if bad}
						<div class="alert" role="alert">
							{bad} row{bad > 1 ? 's need' : ' needs'} fixing. Correct {bad > 1 ? 'them' : 'it'} in your spreadsheet, save as CSV and check the file again. Nothing has been saved.
						</div>
						<label class="check"><input type="checkbox" bind:checked={showOnlyProblems} /> Show only rows with problems</label>
					{:else}
						<dl class="totals">
							<div><dt>{NOUN[kind][1][0].toUpperCase() + NOUN[kind][1].slice(1)}</dt><dd>{preview.valid}</dd></div>
							{#each Object.entries(preview.totals) as [k, v] (k)}<div><dt>{TOTALS[k] ?? k}</dt><dd class="num">{naira(v)}</dd></div>{/each}
							<div><dt>Posted on</dt><dd>{fmtDate(preview.asOf)}</dd></div>
						</dl>
						<form method="POST" action="?/commit&tab={kind}" use:enhance={keepForm}>
							<input type="hidden" name="kind" value={preview.kind} />
							<input type="hidden" name="as_of" value={preview.asOf} />
							<input type="hidden" name="filename" value={preview.filename} />
							<input type="hidden" name="csv" value={preview.csv} />
							<button class="btn primary" disabled={busy}>{busy ? 'Importing…' : `Import ${preview.valid} ${NOUN[kind][preview.valid === 1 ? 0 : 1]}`}</button>
						</form>
					{/if}
				{/if}
			</div>
			{#if !preview.error && preview.rows.length}
				<div class="table-wrap">
					<table class="data">
						<thead>
							<tr>
								<th>Row</th>
								{#each COLS[kind] as [h, , num] (h)}<th class:num>{h}</th>{/each}
								<th>Check</th>
							</tr>
						</thead>
						<tbody>
							{#each preview.rows.filter((r) => !showOnlyProblems || r.errors.length) as r (r.line)}
								<tr class:problem={r.errors.length}>
									<td class="mono muted">{r.line}</td>
									{#each COLS[kind] as [h, get, num] (h)}<td class:num>{get(r)}</td>{/each}
									<td>
										{#if r.errors.length}
											<ul class="errs">{#each r.errors as e (e)}<li>{e}</li>{/each}</ul>
										{:else}
											<span class="badge green">Ready</span>
										{/if}
									</td>
								</tr>
							{/each}
						</tbody>
					</table>
				</div>
			{/if}
		</section>
	{/if}

	{#if data.history.length}
		<section class="card flush">
			<div class="card-head"><h2>Past imports</h2></div>
			<div class="table-wrap">
				<table class="data">
					<thead><tr><th>When</th><th>What</th><th>File</th><th class="num">Rows</th><th>As of</th><th>By</th></tr></thead>
					<tbody>
						{#each data.history as h (h.created_at)}
							<tr>
								<td>{fmtDateTime(h.created_at)}</td>
								<td style="text-transform: capitalize">{h.kind}</td>
								<td class="mono small">{h.filename || '—'}</td>
								<td class="num">{h.rows}</td>
								<td>{fmtDate(h.as_of)}</td>
								<td class="small">{h.email}</td>
							</tr>
						{/each}
					</tbody>
				</table>
			</div>
		</section>
	{/if}
</div>

<style>
	.pane {
		display: flex;
		flex-direction: column;
		gap: 14px;
		padding-top: 16px;
	}
	.card.flush .pane {
		padding: 16px 20px;
	}
	.pane > p {
		max-width: 72ch;
	}
	.how {
		display: flex;
		align-items: center;
		flex-wrap: wrap;
		gap: 12px;
	}
	.how .btn {
		display: inline-flex;
		align-items: center;
		gap: 8px;
	}
	.how :global(svg) {
		transform: rotate(90deg);
	}
	.totals {
		display: flex;
		flex-wrap: wrap;
		gap: 12px 32px;
		margin: 0;
	}
	.totals dt {
		font-size: 12.5px;
		color: var(--muted);
	}
	.totals dd {
		margin: 0;
		font-weight: 700;
		font-size: 17px;
		color: var(--navy);
	}
	tr.problem td {
		background: #fdf3f3;
	}
	.errs {
		margin: 0;
		padding-left: 16px;
		color: var(--red);
		font-size: 13px;
	}
</style>
