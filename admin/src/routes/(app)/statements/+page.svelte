<script lang="ts">
	import { fmtDate } from '#lib/backoffice.ts';
	import { inChunks, postAction } from '#lib/bulk.ts';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	const withEmail = $derived(data.members.filter((m) => m.email));
	const without = $derived(data.members.filter((m) => !m.email));
	let selected = $state<Record<number, boolean>>({});
	const chosen = $derived(withEmail.filter((m) => selected[m.id] ?? true));
	let run = $state<{ done: number; total: number; failed: string[]; finished: boolean } | null>(null);
	let confirming = $state(false);
	/** Editing a date switches the period to custom, so the dates typed are the ones used. */
	const toCustom = (e: Event & { currentTarget: HTMLInputElement }) => {
		const select = e.currentTarget.form?.elements.namedItem('period') as HTMLSelectElement | null;
		if (select) select.value = 'custom';
	};

	async function send() {
		confirming = false;
		const ids = chosen.map((m) => String(m.id));
		run = { done: 0, total: ids.length, failed: [], finished: false };
		const failed = await inChunks(
			ids,
			5,
			async (chunk) => {
				const r = await postAction('?/send', { from: data.from, to: data.to, member: chunk });
				if (r.type === 'success') return { failed: (r.data as { failed: string[] }).failed };
				return { failed: [`${chunk.length} statement${chunk.length > 1 ? 's' : ''} could not be sent.`] };
			},
			(done) => (run = { ...run!, done })
		);
		run = { done: ids.length, total: ids.length, failed, finished: true };
	}
</script>

<svelte:head><title>Statements | FinGlobe back office</title></svelte:head>

<div class="stack">
	<div class="page-head">
		<div>
			<h1>Email statements</h1>
			<p class="muted small">Send each member their statement for a period: balances at the start and end, and every transaction in between.</p>
		</div>
	</div>

	<section class="card">
		<form method="GET" class="filters">
			<label class="field"
				><span>Period</span>
				<select name="period" onchange={(e) => e.currentTarget.form?.requestSubmit()}>
					{#each data.presets as p (p.key)}<option value={p.key} selected={data.period === p.key}>{p.label}</option>{/each}
					<option value="custom" selected={data.period === 'custom'}>Custom dates</option>
				</select>
			</label>
			<label class="field"><span>From</span><input type="date" name="from" value={data.from} max={data.today} oninput={toCustom} /></label>
			<label class="field"><span>To</span><input type="date" name="to" value={data.to} max={data.today} oninput={toCustom} /></label>
			<button class="btn">Update</button>
		</form>
		<p class="small">Statements will cover <b>{fmtDate(data.from)} – {fmtDate(data.to)}</b>.</p>
	</section>

	{#if run}
		<div class="alert {run.finished ? (run.failed.length ? '' : 'ok') : 'info'}" role="status">
			{#if !run.finished}
				Sending… {run.done} of {run.total} <progress max={run.total} value={run.done}></progress>
			{:else}
				Sent {run.total - run.failed.length} of {run.total} statements.
				{#if run.failed.length}<ul>{#each run.failed as f (f)}<li>{f}</li>{/each}</ul>{/if}
			{/if}
		</div>
	{/if}

	<section class="card flush">
		<div class="card-head">
			<h2>{chosen.length} of {withEmail.length} members selected</h2>
			<div class="tools">
				<button type="button" class="btn small" onclick={() => (selected = {})}>Select all</button>
				<button type="button" class="btn small" onclick={() => (selected = Object.fromEntries(withEmail.map((m) => [m.id, false])))}>Select none</button>
			</div>
		</div>
		<div class="table-wrap">
			<table class="data">
				<thead><tr><th style="width: 40px"></th><th>Member</th><th>Category</th><th>Email</th><th></th></tr></thead>
				<tbody>
					{#each withEmail as m (m.id)}
						<tr>
							<td><input type="checkbox" aria-label="Send to {m.first_name} {m.surname}" checked={selected[m.id] ?? true} onchange={(e) => (selected[m.id] = e.currentTarget.checked)} /></td>
							<td>{m.first_name} {m.surname} <span class="mono muted small">{m.member_no}</span></td>
							<td class="small">{m.category}</td>
							<td class="small">{m.email}</td>
							<td class="num"><a class="small" href="/members/{m.id}/statement?from={data.from}&to={data.to}">Preview</a></td>
						</tr>
					{/each}
				</tbody>
			</table>
		</div>
		{#if without.length}
			<p class="muted small pad">
				{without.length} active member{without.length > 1 ? 's have' : ' has'} no email address and won’t get one:
				{#each without as m, i (m.id)}{i ? ', ' : ''}<a href="/members/{m.id}/edit">{m.first_name} {m.surname}</a>{/each}.
			</p>
		{/if}
	</section>

	<div class="go">
		{#if confirming}
			<span class="small">Email {chosen.length} statement{chosen.length === 1 ? '' : 's'} for {fmtDate(data.from)} – {fmtDate(data.to)}?</span>
			<button class="btn primary" onclick={send}>Yes, send now</button>
			<button class="btn" onclick={() => (confirming = false)}>Cancel</button>
		{:else}
			<button class="btn primary" disabled={!chosen.length || (run !== null && !run.finished)} onclick={() => (confirming = true)}>
				Email {chosen.length} statement{chosen.length === 1 ? '' : 's'}
			</button>
		{/if}
	</div>
</div>

<style>
	.tools,
	.go {
		display: flex;
		align-items: center;
		gap: 10px;
		flex-wrap: wrap;
	}
	.pad {
		padding: 12px 20px;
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
