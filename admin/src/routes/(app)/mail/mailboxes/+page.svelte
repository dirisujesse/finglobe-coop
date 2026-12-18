<script lang="ts">
	import { enhance } from '$app/forms';
	import { fmtDateTime } from '#lib/backoffice.ts';
	import MailboxFields from './MailboxFields.svelte';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
	let busy = $state(false);
</script>

<svelte:head><title>Mailboxes | Mail | FinGlobe back office</title></svelte:head>

<div class="stack">
	<div class="page-head">
		<div>
			<div class="crumbs"><a href="/mail">Mail</a> / Mailboxes</div>
			<h1>Mailboxes</h1>
			<p class="muted small">Shared addresses, who works in each, and who hears about new mail. Each mailbox is visible only to the staff given access, administrators included.</p>
		</div>
	</div>

	{#if form?.message}<div class="alert" role="alert">{form.message}</div>{/if}

	<section class="card flush">
		<div class="table-wrap">
			<table class="data">
				<thead><tr><th>Address</th><th>Name</th><th>Type</th><th class="num">Staff</th><th class="num">Open</th><th>Last email in</th><th></th></tr></thead>
				<tbody>
					{#each data.mailboxes as m (m.id)}
						<tr class:muted={!m.active}>
							<td><a href="/mail/mailboxes/{m.id}" class="mono">{m.address}</a></td>
							<td>{m.name}<br /><span class="small muted">{m.purpose}</span></td>
							<td>{#if !m.active}<span class="badge">inactive</span>{:else if m.receives}<span class="badge green text">Send and receive</span>{:else}<span class="badge text">Send-only</span>{/if}</td>
							<td class="num">{m.staff}</td>
							<td class="num">{m.receives ? m.open : '—'}</td>
							<td class="small">{m.receives ? (m.last_in ? fmtDateTime(m.last_in) : 'Nothing yet') : '—'}</td>
							<td><a class="btn small" href="/mail/mailboxes/{m.id}">Edit</a></td>
						</tr>
					{/each}
				</tbody>
			</table>
		</div>
	</section>

	<section class="card">
		<details class="disclosure" open={Boolean(form?.message)}>
			<summary>Add a mailbox</summary>
			<form
				method="POST"
				action="?/create"
				class="form"
				use:enhance={() => {
					busy = true;
					return async ({ update }) => {
						await update({ reset: false });
						busy = false;
					};
				}}
			>
				<MailboxFields people={data.people} />
				<div><button class="btn primary" disabled={busy}>Add mailbox</button></div>
			</form>
		</details>
	</section>

	<section class="card">
		<h2>Connecting an address</h2>
		<ol class="small steps">
			<li>Add the mailbox here and choose who can work in it.</li>
			<li>In Cloudflare: <b>finglobecoop.com → Email → Email Routing → Routing rules</b>, create a custom address (e.g. <span class="mono">loans</span>) with action <b>Send to a Worker</b> → <span class="mono">finglobe-backoffice</span>.</li>
			<li>Send a test email to it. It should appear in Mail within a minute; “Last email in” above confirms it.</li>
		</ol>
		<p class="small muted">Send-only mailboxes need no routing rule. A “Send from” address must be on a domain set up under Email → Email Sending (today: mail.finglobecoop.com).</p>
	</section>
</div>

<style>
	.steps {
		margin: 0 0 10px;
		padding-left: 20px;
		display: flex;
		flex-direction: column;
		gap: 6px;
	}
</style>
