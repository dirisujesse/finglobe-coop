<script lang="ts">
	import EmptyState from '#lib/components/EmptyState.svelte';
	import { badge, fullName, naira } from '#lib/backoffice.ts';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	const total = (k: 'savings' | 'shares' | 'investments' | 'loans') => data.members.reduce((s, m) => s + m[k], 0);
</script>

<svelte:head><title>Members | FinGlobe back office</title></svelte:head>

<div class="stack">
	<div class="page-head">
		<div><h1>Members</h1><p class="muted small">{data.members.length} shown</p></div>
		<div class="actions"><a class="btn primary" href="/members/new">Add member</a></div>
	</div>

	<form class="filters" method="GET">
		<label class="field"><span>Search</span><input name="q" value={data.q} placeholder="Name, member no, phone, email" /></label>
		<label class="field"><span>Status</span>
			<select name="status">
				{#each ['active', 'suspended', 'exited', 'all'] as s (s)}<option value={s} selected={data.status === s}>{s === 'all' ? 'All' : s[0].toUpperCase() + s.slice(1)}</option>{/each}
			</select>
		</label>
		<label class="field"><span>Category</span>
			<select name="category">
				<option value="">All</option>
				{#each ['Investor', 'Cooperator'] as c (c)}<option selected={data.category === c}>{c}</option>{/each}
			</select>
		</label>
		<button class="btn">Filter</button>
	</form>

	<div class="card flush">
		{#if data.members.length}
			<div class="table-wrap">
				<table class="data">
					<thead>
						<tr><th>Member</th><th>Category</th><th>Phone</th><th class="num">Savings</th><th class="num">Shares</th><th class="num">Investments</th><th class="num">Loans owed</th><th>Status</th></tr>
					</thead>
					<tbody>
						{#each data.members as m (m.id)}
							<tr>
								<td><a href="/members/{m.id}"><b>{fullName(m)}</b></a><div class="muted small mono">{m.member_no}</div></td>
								<td>{m.category}</td>
								<td>{m.phone}</td>
								<td class="num">{naira(m.savings)}</td>
								<td class="num">{naira(m.shares)}</td>
								<td class="num">{naira(m.investments)}</td>
								<td class="num">{naira(m.loans)}</td>
								<td><span class={badge(m.status)}>{m.status}</span></td>
							</tr>
						{/each}
					</tbody>
					<tfoot>
						<tr><td colspan="3">Total</td><td class="num">{naira(total('savings'))}</td><td class="num">{naira(total('shares'))}</td><td class="num">{naira(total('investments'))}</td><td class="num">{naira(total('loans'))}</td><td></td></tr>
					</tfoot>
				</table>
			</div>
		{:else}
			{#if data.q || data.category || data.status !== 'active'}
				<EmptyState icon="users" title="No members match">Try a different search or filter.</EmptyState>
			{:else}
				<EmptyState icon="users" title="No members yet" action={{ href: '/members/new', label: 'Add a member' }}>
					Approve a website application to create a member automatically, or add members who joined offline.
				</EmptyState>
			{/if}
		{/if}
	</div>
</div>
