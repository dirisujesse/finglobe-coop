<script lang="ts">
	import { monthName, naira } from '#lib/backoffice.ts';
	import { fmtDate } from '#lib/backoffice.ts';
	import { inChunks, postAction } from '#lib/bulk.ts';
	import EmptyState from '#lib/components/EmptyState.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	let showAll = $state(false);
	const behind = $derived(data.rows.filter((r) => r.arrears > 0));
	const shown = $derived(showAll ? data.rows : behind);
	const total = $derived(behind.reduce((s, r) => s + r.arrears, 0));
	const remindable = $derived(behind.filter((r) => r.email));
	let run = $state<{ done: number; total: number; failed: string[]; finished: boolean } | null>(null);
	let confirming = $state(false);
	const short = (ym: string) => monthName(ym).slice(0, 3);

	async function remind(ids: number[]) {
		confirming = false;
		run = { done: 0, total: ids.length, failed: [], finished: false };
		const failed = await inChunks(
			ids.map(String),
			10,
			async (chunk) => {
				const r = await postAction('?/remind', { member: chunk });
				if (r.type === 'success') return { failed: (r.data as { failed: string[] }).failed };
				return { failed: [`${chunk.length} reminder${chunk.length > 1 ? 's' : ''} could not be sent.`] };
			},
			(done) => (run = { ...run!, done })
		);
		run = { done: ids.length, total: ids.length, failed, finished: true };
	}
</script>

<svelte:head><title>Savings arrears | FinGlobe back office</title></svelte:head>

<div class="stack">
	<div class="page-head">
		<div>
			<h1>Savings arrears</h1>
			<p class="muted small">
				Members behind on their agreed monthly savings, counting completed months{data.start ? ` from ${monthName(data.start)}` : ''} (or from when they joined, if later).
				{#if data.canSettings}<a href="/settings">Change the start month</a>{/if}
			</p>
		</div>
	</div>

	{#if data.rows.length}
		<div class="stats">
			<div class="stat"><span class="label">Members behind</span><span class="value">{behind.length}</span><span class="sub">of {data.rows.length} with agreed savings</span></div>
			<div class="stat"><span class="label">Total outstanding</span><span class="value" class:neg={total > 0}>{naira(total)}</span></div>
			<div class="stat"><span class="label">Up to date</span><span class="value">{data.rows.length - behind.length}</span></div>
		</div>
	{/if}

	{#if run}
		<div class="alert {run.finished ? (run.failed.length ? '' : 'ok') : 'info'}" role="status">
			{#if !run.finished}
				Sending reminders… {run.done} of {run.total} <progress max={run.total} value={run.done}></progress>
			{:else}
				Sent {run.total - run.failed.length} of {run.total} reminders.
				{#if run.failed.length}<ul>{#each run.failed as f (f)}<li>{f}</li>{/each}</ul>{/if}
			{/if}
		</div>
	{/if}

	<section class="card flush">
		<div class="card-head">
			<h2>{showAll ? 'All members with agreed savings' : 'Behind on savings'}</h2>
			<div class="tools">
				<label class="check small"><input type="checkbox" bind:checked={showAll} /> Include members who are up to date</label>
				{#if data.canRemind && remindable.length}
					{#if confirming}
						<span class="small">Email {remindable.length} reminder{remindable.length === 1 ? '' : 's'}?</span>
						<button class="btn primary small" onclick={() => remind(remindable.map((r) => r.id))}>Yes, send</button>
						<button class="btn small" onclick={() => (confirming = false)}>Cancel</button>
					{:else}
						<button class="btn primary small" disabled={run !== null && !run.finished} onclick={() => (confirming = true)}>Email reminders to {remindable.length}</button>
					{/if}
				{/if}
			</div>
		</div>
		{#if shown.length}
			<div class="table-wrap">
				<table class="data">
					<thead>
						<tr>
							<th>Member</th>
							<th class="num">Agreed</th>
							<th>Counted from</th>
							<th class="num">Expected</th>
							<th class="num">Paid</th>
							<th class="num">Behind</th>
							<th>Last 6 months</th>
							<th>Last paid</th>
							{#if data.canRemind}<th></th>{/if}
						</tr>
					</thead>
					<tbody>
						{#each shown as r (r.id)}
							<tr>
								<td><a href="/members/{r.id}">{r.first_name} {r.surname}</a> <span class="mono muted small">{r.member_no}</span></td>
								<td class="num">{naira(r.monthly_savings)}</td>
								<td class="small">{monthName(r.since)}</td>
								<td class="num">{naira(r.expected)}</td>
								<td class="num">{naira(r.paid)}</td>
								<td class="num">
									{#if r.arrears}<b class="neg">{naira(r.arrears)}</b><br /><span class="muted small">{r.monthsBehind} mo</span>{:else}<span class="badge green text">Up to date</span>{/if}
								</td>
								<td>
									<span class="months" role="img" aria-label={r.recent.map((m) => `${monthName(m.month)}: ${m.paid < 0 ? 'not counted' : naira(m.paid)}`).join('; ')}>
										{#each r.recent as m (m.month)}
											<span
												class="m"
												class:full={m.paid >= r.monthly_savings}
												class:part={m.paid > 0 && m.paid < r.monthly_savings}
												class:none={m.paid === 0}
												title="{monthName(m.month)}: {m.paid < 0 ? 'not counted' : naira(m.paid)}">{short(m.month)[0]}</span
											>
										{/each}
									</span>
								</td>
								<td class="small">{r.lastPaid ? fmtDate(r.lastPaid) : '—'}</td>
								{#if data.canRemind}
									<td>{#if r.arrears && r.email}<button class="btn small" disabled={run !== null && !run.finished} onclick={() => remind([r.id])}>Remind</button>{/if}</td>
								{/if}
							</tr>
						{/each}
					</tbody>
				</table>
			</div>
			<p class="legend muted small">
				<span class="m full">J</span> paid in full <span class="m part">J</span> part paid <span class="m none">J</span> nothing paid <span class="m">J</span> not counted (before they joined or the start month). This month isn’t shown until it ends.
			</p>
		{:else}
			<EmptyState icon="check" title={data.rows.length ? 'Everyone is up to date' : 'No agreed monthly savings yet'}>
				{data.rows.length ? 'No member is behind on their agreed monthly savings.' : 'Set each member’s agreed monthly savings on their profile to track arrears here.'}
			</EmptyState>
		{/if}
	</section>
</div>

<style>
	.tools {
		display: flex;
		align-items: center;
		gap: 10px;
		flex-wrap: wrap;
	}
	.months {
		display: inline-flex;
		gap: 3px;
	}
	.m {
		display: inline-grid;
		place-items: center;
		width: 20px;
		height: 20px;
		border-radius: var(--radius-xs);
		font: 600 10.5px var(--mono);
		background: #eef0f3;
		color: #8a93a6;
	}
	.m.full {
		background: #2f5bd0;
		color: #fff;
	}
	.m.part {
		background: #c7d4f4;
		color: #1b3a8c;
	}
	.m.none {
		background: #fff;
		color: #c62b32;
		box-shadow: inset 0 0 0 1.5px #c62b32;
	}
	.legend {
		padding: 10px 20px 14px;
		display: flex;
		align-items: center;
		gap: 6px;
		flex-wrap: wrap;
	}
	.legend .m {
		margin-left: 8px;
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
