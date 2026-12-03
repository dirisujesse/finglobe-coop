<script lang="ts">
	import { fmtDateTime } from '#lib/backoffice.ts';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
</script>

<svelte:head><title>Audit log | FinGlobe back office</title></svelte:head>

<div class="stack">
	<div class="page-head">
		<div><h1>Audit log</h1><p class="muted small">Sign-ins and every change made in the back office (latest 300).</p></div>
		<form method="GET" class="filters"><input name="q" value={data.q} placeholder="Filter by action, target or email" style="width: 280px" /></form>
	</div>
	<div class="card flush">
		<div class="table-wrap">
			<table class="data">
				<thead><tr><th>When</th><th>Who</th><th>Action</th><th>Target</th><th>IP</th></tr></thead>
				<tbody>
					{#each data.rows as r (r.id)}
						<tr title={r.details ?? ''}><td class="small">{fmtDateTime(r.at)}</td><td class="small">{r.email ?? '—'}</td><td class="mono small">{r.action}</td><td class="small">{r.target}</td><td class="small muted">{r.ip}</td></tr>
					{:else}
						<tr><td colspan="5" class="empty">Nothing yet.</td></tr>
					{/each}
				</tbody>
			</table>
		</div>
	</div>
</div>
