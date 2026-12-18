<script lang="ts">
	import { page } from '$app/state';
	import { fmtDateTime } from '#lib/backoffice.ts';
	import EmptyState from '#lib/components/EmptyState.svelte';
	import { when } from './mail.ts';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	const TABS = $derived([
		['open', 'Open', data.counts.open],
		['pending', 'Waiting on them', data.counts.pending],
		['closed', 'Closed', null],
		['spam', 'Spam', data.counts.spam || null],
		['all', 'All', null]
	] as const);

	/** The current filters with some changed, as a query string. */
	const href = (changes: Record<string, string | number | null>) => {
		const sp = new URLSearchParams(page.url.search);
		sp.delete('page');
		for (const [k, v] of Object.entries(changes)) {
			if (v === null || v === '') sp.delete(k);
			else sp.set(k, String(v));
		}
		const s = sp.toString();
		return s ? `?${s}` : '/mail';
	};
	const multiBox = $derived(data.mailboxes.filter((m) => m.receives).length > 1);
	const emptyTitle = $derived(
		data.filter.q ? 'Nothing matches your search' : data.status === 'open' ? 'No open conversations' : data.status === 'pending' ? 'Nobody to wait on' : 'Nothing here'
	);
</script>

<svelte:head><title>Mail | FinGlobe back office</title></svelte:head>

<div class="stack">
	<div class="page-head">
		<div>
			<h1>Mail</h1>
			<p class="muted small">
				Email to {data.mailboxes.filter((m) => m.receives && m.active).map((m) => m.address).join(', ') || 'the shared mailboxes'}. Replies go out from the same address.
			</p>
		</div>
		<div class="actions">
			{#if data.isAdmin}<a class="btn" href="/mail/mailboxes">Mailboxes</a>{/if}
			{#if data.canCompose}<a class="btn primary" href="/mail/new">New email</a>{/if}
		</div>
	</div>

	{#if !data.hasAccess && !data.threads.length && data.status === 'open' && !data.filter.q}
		<div class="alert info">{data.isAdmin ? 'You haven’t given yourself a mailbox yet: open Mailboxes, choose one and tick yourself under “Who works in this mailbox”.' : 'You haven’t been given a mailbox yet. An administrator can add you under Mail → Mailboxes;'} Conversations assigned to you also show here.</div>
	{/if}

	<section class="card flush">
		<nav class="tabs pad" aria-label="Conversation status">
			{#each TABS as [key, text, n] (key)}
				<a href={href({ status: key === 'open' ? null : key })} class:on={data.status === key} aria-current={data.status === key ? 'page' : undefined}>{text}{n ? ` (${n})` : ''}</a>
			{/each}
		</nav>
		<form method="GET" class="filters pad-f">
			{#if data.status !== 'open'}<input type="hidden" name="status" value={data.status} />{/if}
			{#if multiBox}
				<label class="field"><span>Mailbox</span>
					<select name="box" onchange={(e) => e.currentTarget.form?.requestSubmit()}>
						<option value="">All mailboxes</option>
						{#each data.mailboxes.filter((m) => m.receives) as m (m.id)}<option value={m.id} selected={data.filter.mailbox === m.id}>{m.address}</option>{/each}
					</select>
				</label>
			{/if}
			<label class="field"><span>Assigned to</span>
				<select name="who" onchange={(e) => e.currentTarget.form?.requestSubmit()}>
					<option value="">Anyone</option>
					<option value="me" selected={data.filter.assignee === 'me'}>Me</option>
					<option value="none" selected={data.filter.assignee === 'none'}>Nobody yet</option>
					{#each data.people.filter((p) => p.id !== data.me) as p (p.id)}<option value={p.id} selected={data.filter.assignee === String(p.id)}>{p.name || p.email}</option>{/each}
				</select>
			</label>
			<label class="field grow"><span>Search</span><input type="search" name="q" value={data.filter.q} placeholder="Name, email, subject or words in the message" /></label>
			<button class="btn">Search</button>
			{#if data.filter.q || data.filter.assignee || data.filter.mailbox}<a class="btn" href={href({ q: null, who: null, box: null })}>Clear</a>{/if}
		</form>

		{#if data.threads.length}
			<ul class="threads" aria-label="Conversations">
				{#each data.threads as t (t.id)}
					<li class:unread={t.unread && t.status !== 'spam'}>
						<a href="/mail/{t.id}">
							<span class="who">
								<span class="dot" aria-hidden="true"></span>
								<span class="name">{t.contact_name || t.contact_email || 'Unknown sender'}</span>
								{#if t.message_count > 1}<span class="n muted">{t.message_count}</span>{/if}
							</span>
							<span class="what">
								<span class="subject">{t.subject || '(no subject)'}</span>
								<span class="snippet muted">{#if t.last_direction === 'out'}You: {/if}{t.snippet}</span>
							</span>
							<span class="meta">
								<span class="time" title={fmtDateTime(t.last_message_at)}>{when(t.last_message_at)}</span>
								<span class="tags">
									{#if multiBox && !data.filter.mailbox}<span class="badge text">{t.mailbox_address.split('@')[0]}@</span>{/if}
									{#if t.assignee_email}<span class="badge blue text" title="Assigned to {t.assignee_email}">{t.assigned_to === data.me ? 'Me' : (t.assignee_name || t.assignee_email).split(' ')[0]}</span>{/if}
									{#if data.status === 'all' && t.status !== 'open'}<span class="badge text">{t.status === 'pending' ? 'waiting' : t.status}</span>{/if}
									{#if t.unread && t.status !== 'spam'}<span class="sr">unread</span>{/if}
								</span>
							</span>
						</a>
					</li>
				{/each}
			</ul>
			{#if data.more || data.page > 1}
				<div class="pager">
					{#if data.page > 1}<a class="btn small" href={href({ page: data.page - 1 })}>Newer</a>{/if}
					{#if data.more}<a class="btn small" href={href({ page: data.page + 1 })}>Older</a>{/if}
				</div>
			{/if}
		{:else}
			<EmptyState icon="mail" title={emptyTitle}>
				{#if data.status === 'open' && !data.filter.q}New email to the shared mailboxes lands here. Replies you send move a conversation to “Waiting on them”.{/if}
			</EmptyState>
		{/if}
	</section>
</div>

<style>
	.actions {
		display: flex;
		gap: 8px;
	}
	.pad {
		padding: 8px 20px 0;
	}
	.pad-f {
		padding: 14px 20px;
		border-bottom: 1px solid var(--line);
	}
	.grow {
		flex: 1;
		min-width: 220px;
	}
	.threads {
		list-style: none;
		margin: 0;
		padding: 0;
	}
	.threads li + li {
		border-top: 1px solid var(--line);
	}
	.threads a {
		display: grid;
		grid-template-columns: minmax(140px, 220px) minmax(0, 1fr) auto;
		gap: 16px;
		align-items: center;
		padding: 12px 20px;
		color: var(--navy);
	}
	.threads a:hover {
		background: #f7f8fa;
	}
	.who {
		display: flex;
		align-items: center;
		gap: 8px;
		min-width: 0;
	}
	.dot {
		width: 8px;
		height: 8px;
		border-radius: 50%;
		flex: none;
	}
	.unread .dot {
		background: var(--red);
	}
	.name,
	.subject,
	.snippet {
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.name {
		font-weight: 500;
	}
	.unread .name,
	.unread .subject {
		font-weight: 700;
	}
	.n {
		font-size: 12px;
	}
	.what {
		display: flex;
		gap: 8px;
		min-width: 0;
		align-items: baseline;
	}
	.subject {
		flex: none;
		max-width: 60%;
	}
	.snippet {
		font-size: 13.5px;
	}
	.meta {
		display: flex;
		align-items: center;
		gap: 10px;
		justify-content: flex-end;
	}
	.time {
		font-size: 12.5px;
		color: var(--muted);
		white-space: nowrap;
	}
	.tags {
		display: flex;
		gap: 4px;
	}
	.sr {
		position: absolute;
		width: 1px;
		height: 1px;
		overflow: hidden;
		clip: rect(0 0 0 0);
	}
	.pager {
		display: flex;
		justify-content: center;
		gap: 8px;
		padding: 14px;
		border-top: 1px solid var(--line);
	}
	@media (max-width: 760px) {
		.threads a {
			grid-template-columns: minmax(0, 1fr) auto;
			gap: 4px 12px;
		}
		.what {
			grid-column: 1 / -1;
			grid-row: 2;
			flex-direction: column;
			gap: 2px;
		}
		.subject {
			max-width: 100%;
		}
		.meta {
			grid-row: 1;
			grid-column: 2;
		}
	}
</style>
