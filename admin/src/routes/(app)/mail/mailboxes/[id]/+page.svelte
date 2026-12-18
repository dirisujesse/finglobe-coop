<script lang="ts">
	import { enhance } from '$app/forms';
	import { page } from '$app/state';
	import { badge } from '#lib/backoffice.ts';
	import MailboxFields from '../MailboxFields.svelte';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
	let busy = $state(false);
	const submit = () => {
		busy = true;
		return async ({ update }: { update: (o?: { reset?: boolean }) => Promise<void> }) => {
			await update({ reset: false });
			busy = false;
		};
	};
	const b = $derived(data.box);
	const local = $derived(b.address.split('@')[0]);
</script>

<svelte:head><title>{b.address} | Mailboxes | FinGlobe back office</title></svelte:head>

<div class="stack narrow">
	<div class="page-head">
		<div>
			<div class="crumbs"><a href="/mail">Mail</a> / <a href="/mail/mailboxes">Mailboxes</a> / {b.address}</div>
			<h1>{b.address}</h1>
			<p class="muted">{b.name}{b.purpose ? ` · ${b.purpose}` : ''}</p>
		</div>
		{#if data.mine && b.receives}<div class="actions"><a class="btn" href="/mail?box={b.id}&status=all">Conversations</a></div>{/if}
	</div>

	{#if form?.message}<div class="alert" role="alert">{form.message}</div>{/if}
	{#if form?.ok}<div class="alert ok" role="status">{form.action === 'mail.mailbox.access' ? 'Access saved.' : 'Mailbox saved.'}</div>{/if}
	{#if page.url.searchParams.has('created') && !form}
		<div class="alert ok" role="status">
			Mailbox added. {#if b.receives}To start receiving, route <span class="mono">{local}@</span> to the Worker in Cloudflare (Email Routing → Routing rules → Send to a Worker → finglobe-backoffice), then choose who works in it below.{:else}Choose who can send from it below.{/if}
		</div>
	{/if}

	<section class="card">
		<h2>Who works in this mailbox</h2>
		<p class="small muted">Only the people ticked here see its conversations, administrators included (anyone else only sees a conversation if it’s assigned to them). Officers and administrators reply; viewers only read. For a send-only mailbox, access means they can send from it.</p>
		<form method="POST" action="?/access" class="form" use:enhance={submit}>
			<div class="table-wrap">
				<table class="data">
					<thead><tr><th>Staff member</th><th>Role</th><th>Access</th><th>Email me about new mail</th></tr></thead>
					<tbody>
						{#each data.access as s (s.id)}
							<tr>
								<td>{s.name || s.email}{#if s.name}<br /><span class="small muted">{s.email}</span>{/if}</td>
								<td><span class={badge(s.role)}>{s.role}</span></td>
								<td><label class="check"><input type="checkbox" name="staff" value={s.id} checked={Boolean(s.member)} /> <span class="sr">Access for {s.name || s.email}</span></label></td>
								<td><label class="check"><input type="checkbox" name="notify" value={s.id} checked={Boolean(s.member && s.notify)} disabled={!b.receives} /> <span class="sr">Notify {s.name || s.email}</span></label></td>
							</tr>
						{/each}
					</tbody>
				</table>
			</div>
			<p class="small muted">Notices name the sender and subject only, with a link here; the email itself stays in the back office.</p>
			<div><button class="btn primary" disabled={busy}>Save access</button></div>
		</form>
	</section>

	<section class="card">
		<h2>Settings</h2>
		<form method="POST" action="?/save" class="form" use:enhance={submit}>
			<MailboxFields box={b} people={data.people} />
			<div><button class="btn primary" disabled={busy}>Save</button></div>
		</form>
	</section>
</div>

<style>
	.narrow {
		max-width: 920px;
	}
	.sr {
		position: absolute;
		width: 1px;
		height: 1px;
		overflow: hidden;
		clip: rect(0 0 0 0);
	}
</style>
