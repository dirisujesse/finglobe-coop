<script lang="ts">
	import EmptyState from '#lib/components/EmptyState.svelte';
	import { enhance } from '$app/forms';
	import { badge, fmtDateTime } from '#lib/backoffice.ts';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
	const tabs = $derived([
		['pending', `Pending (${data.counts?.pending ?? 0})`],
		['approved', `Approved (${data.counts?.approved ?? 0})`],
		['rejected', `Rejected (${data.counts?.rejected ?? 0})`],
		['all', `All (${data.counts?.total ?? 0})`]
	]);
</script>

<svelte:head><title>Applications | FinGlobe back office</title></svelte:head>

<div class="stack">
	<div class="page-head">
		<div><h1>Membership applications</h1><p class="muted small">Submitted through the website (fetched from Firestore automatically). Approving one creates the member record.</p></div>
		<form method="POST" action="?/import" use:enhance class="actions">
			<button class="btn" title="New applications are fetched automatically about once a minute; this checks right away">Check for new applications</button>
		</form>
	</div>
	{#if form?.message}<div class="alert">{form.message}</div>{/if}
	{#if form?.ok}<div class="alert ok">Imported {form.added} new application{form.added === 1 ? '' : 's'} ({form.total} in Firestore).</div>{/if}

	<div class="card flush">
		<div class="card-head">
			<div class="tabs" style="border: 0">
				{#each tabs as [key, text] (key)}
					<a href="?status={key}{data.q ? `&q=${encodeURIComponent(data.q)}` : ''}" class:on={data.status === key}>{text}</a>
				{/each}
			</div>
			<form class="filters" method="GET">
				<input type="hidden" name="status" value={data.status} />
				<input name="q" value={data.q} placeholder="Search name, ref, email, phone" aria-label="Search applications" style="width: 260px" />
			</form>
		</div>
		{#if data.applications.length}
			<div class="table-wrap">
				<table class="data">
					<thead><tr><th>Applicant</th><th>Membership</th><th>Contact</th><th>Submitted</th><th>Status</th></tr></thead>
					<tbody>
						{#each data.applications as a (a.ref)}
							<tr>
								<td><a href="/applications/{a.ref}"><b>{a.full_name}</b></a><div class="muted small mono">{a.ref}</div></td>
								<td>{a.category}</td>
								<td>{a.email}<div class="muted small">{a.phone}</div></td>
								<td>{fmtDateTime(a.created_at)}</td>
								<td><span class={badge(a.status)}>{a.status}</span></td>
							</tr>
						{/each}
					</tbody>
				</table>
			</div>
		{:else}
			<EmptyState icon="inbox" title={data.q ? `No applications match “${data.q}”` : data.status === 'pending' ? 'You’re all caught up' : `No ${data.status === 'all' ? '' : data.status} applications`}>
				{data.status === 'pending' && !data.q ? 'New applications from the website appear here within a minute of being submitted.' : ''}
			</EmptyState>
		{/if}
	</div>
</div>
