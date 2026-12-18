<script lang="ts">
	import { enhance } from '$app/forms';
	import { page } from '$app/state';
	import { badge, fmtDateTime, label } from '#lib/backoffice.ts';
	import { fmtSize, STATUS_LABEL, when } from '../mail.ts';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
	const t = $derived(data.thread);
	let busy = $state(false);
	let mode = $state<'reply' | 'note'>('reply');
	let images = $state<Record<number, boolean>>({});
	let plain = $state<Record<number, boolean>>({});
	let expanded = $state<Record<number, boolean>>({});

	const submit = () => {
		busy = true;
		return async ({ update, result }: { update: (o?: { reset?: boolean }) => Promise<void>; result: { type: string } }) => {
			await update({ reset: result.type === 'success' });
			busy = false;
		};
	};
	const autoSubmit = (e: Event) => (e.currentTarget as HTMLSelectElement).form?.requestSubmit();

	/** Older messages fold away so the latest are easy to read. */
	const folded = (i: number, id: number) => data.messages.length > 4 && i < data.messages.length - 3 && !expanded[id];

	/** Sizes an email's frame to its content (the frame may finish loading before the page is interactive). */
	function fit(f: HTMLIFrameElement) {
		const size = () => {
			try {
				const doc = f.contentDocument;
				if (!doc || doc.readyState !== 'complete' || doc.URL === 'about:blank') return;
				// The body's height, not the document's (which is never shorter than the frame itself).
				f.style.height = `${Math.min(Math.max(Math.ceil(doc.body?.scrollHeight ?? 0) + 16, 60), 4000)}px`;
			} catch {
				// not readable: keep the default height
			}
		};
		size();
		f.addEventListener('load', size);
		return () => f.removeEventListener('load', size);
	}

	const DONE: Record<string, string> = {
		'mail.note': 'Note added. Only staff can see it.',
		'mail.assign': 'Assignment updated.',
		'mail.status': 'Status updated.',
		'mail.spam': 'Moved to Spam.',
		'mail.unblock': 'Sender unblocked.',
		'mail.member': 'Member link updated.'
	};
	const verified = (auth: string) => /dmarc=pass|dkim=pass/.test(auth);
	const who = (m: { from_name: string; from_email: string }) => m.from_name || m.from_email;
	const addrs = (list: { name: string; address: string }[]) => list.map((a) => (a.name ? `${a.name} <${a.address}>` : a.address)).join(', ');
</script>

<svelte:head><title>{t.subject || 'Conversation'} | Mail | FinGlobe back office</title></svelte:head>

<div class="stack">
	<div class="page-head">
		<div>
			<div class="crumbs"><a href="/mail">Mail</a> / {t.mailbox_address}</div>
			<h1>{t.subject || '(no subject)'}</h1>
			<p class="muted">
				With <b>{t.contact_name || t.contact_email}</b>{#if t.contact_name}{' '}<span class="mono small">&lt;{t.contact_email}&gt;</span>{/if}
				{#if data.member}{' · '}<a href="/members/{data.member.id}">{data.member.first_name} {data.member.surname}</a> <span class="mono small">{data.member.member_no}</span>{/if}
				· <span class={badge(t.status === 'open' ? 'pending' : t.status === 'pending' ? 'approved' : t.status === 'spam' ? 'rejected' : 'exited')}>{STATUS_LABEL[t.status]}</span>
			</p>
		</div>
	</div>

	{#if form?.message}<div class="alert" role="alert">{form.message}</div>{/if}
	{#if page.url.searchParams.has('sent') && !form}<div class="alert ok" role="status">Sent to {t.contact_email}. Their reply will come back to this conversation.</div>{/if}
	{#if form?.ok && form.action === 'mail.reply'}
		<div class="alert ok" role="status">Sent to {'to' in form ? form.to : 'the contact'}.{'closed' in form && form.closed ? ' The conversation is closed.' : ' It’s now waiting on them; their reply will reopen it.'}</div>
	{:else if form?.ok && DONE[form.action]}<div class="alert ok" role="status">{DONE[form.action]}</div>{/if}
	{#if data.blocked}<div class="alert info small">Mail from {t.contact_email} goes straight to Spam.</div>{/if}

	<div class="layout">
		<div class="conversation">
			{#each data.messages as m, i (m.id)}
				{#if folded(i, m.id)}
					<button class="msg folded" onclick={() => (expanded[m.id] = true)}>
						<span class="from">{m.direction === 'note' ? `Note by ${m.staff_name || m.staff_email}` : m.direction === 'out' ? (m.staff_name || m.from_name) : who(m)}</span>
						<span class="muted ellipsis">{m.body_text.replace(/\s+/g, ' ').slice(0, 140)}</span>
						<span class="muted small">{when(m.created_at)}</span>
					</button>
				{:else if m.direction === 'note'}
					<article class="msg note" aria-label="Internal note">
						<header>
							<span><b>Note</b> by {m.staff_name || m.staff_email} <span class="muted small">· only staff see this</span></span>
							<span class="muted small" title={fmtDateTime(m.created_at)}>{fmtDateTime(m.created_at)}</span>
						</header>
						<div class="text">{m.body_text}</div>
					</article>
				{:else}
					<article class="msg" class:out={m.direction === 'out'}>
						<header>
							<span class="from">
								{#if m.direction === 'out'}
									<b>{m.staff_name || m.staff_email || m.from_name}</b> <span class="muted small">from {m.reply_to || m.from_email}</span>
								{:else}
									<b>{who(m)}</b>{#if m.from_name}{' '}<span class="mono small muted">&lt;{m.from_email}&gt;</span>{/if}
								{/if}
							</span>
							<span class="muted small" title={fmtDateTime(m.created_at)}>
								{fmtDateTime(m.sent_at ?? m.created_at)}
								{#if m.auth}<span class="auth" title="Sender checks by the receiving server: {m.auth}">{verified(m.auth) ? '✓ verified sender' : m.auth}</span>{/if}
							</span>
						</header>
						<p class="small muted recips">
							To {addrs(m.to) || '—'}{#if m.cc.length}{` · Cc ${addrs(m.cc)}`}{/if}{#if m.reply_to && m.direction === 'in' && m.reply_to !== m.from_email}{` · Reply-To ${m.reply_to}`}{/if}
						</p>
						{#if m.has_html && !plain[m.id]}
							<iframe
								title="Email from {who(m)}"
								src="/mail/message/{m.id}{images[m.id] ? '?images=1' : ''}"
								sandbox="allow-same-origin allow-popups allow-popups-to-escape-sandbox"
								referrerpolicy="no-referrer"
								{@attach fit}
							></iframe>
							<div class="html-tools small">
								{#if !images[m.id]}<button class="linkish" onclick={() => (images[m.id] = true)}>Show remote images</button> ·{/if}
								<button class="linkish" onclick={() => (plain[m.id] = true)}>Plain text</button>
							</div>
						{:else}
							<div class="text">{m.body_text || '(no text)'}</div>
							{#if m.has_html}<div class="html-tools small"><button class="linkish" onclick={() => (plain[m.id] = false)}>Formatted view</button></div>{/if}
						{/if}
						{#if m.attachments.length}
							<ul class="files">
								{#each m.attachments as a (a.id)}
									<li>
										{#if a.stored}<a href="/mail/attachment/{a.id}" download={a.filename}>{a.filename}</a>{:else}<span>{a.filename}</span> <span class="muted">(too large to keep)</span>{/if}
										<span class="muted">{fmtSize(a.size)}</span>
									</li>
								{/each}
							</ul>
						{/if}
					</article>
				{/if}
			{/each}

			{#if data.canWork}
				<section class="card composer">
					<div class="tabs" role="tablist">
						<button role="tab" aria-selected={mode === 'reply'} class:on={mode === 'reply'} onclick={() => (mode = 'reply')}>Reply</button>
						<button role="tab" aria-selected={mode === 'note'} class:on={mode === 'note'} onclick={() => (mode = 'note')}>Internal note</button>
					</div>
					{#if mode === 'reply'}
						<form method="POST" action="?/reply" class="form" enctype="multipart/form-data" use:enhance={submit}>
							<p class="small muted">
								To <b>{t.contact_name ? `${t.contact_name} <${t.contact_email}>` : t.contact_email}</b> · from {t.mailbox_address}{data.sendFrom && data.sendFrom !== t.mailbox_address ? ` (sent as ${data.sendFrom})` : ''}. Your signature and their last email are added below your reply.
							</p>
							<label class="field"><span>Cc <span class="hint">(optional, separate with commas)</span></span><input name="cc" value={data.cc} maxlength="2000" /></label>
							<label class="field"><span>Your reply</span><textarea name="body" rows="8" required maxlength="50000"></textarea></label>
							<label class="field"><span>Attachments <span class="hint">(up to 10 files, 15 MB in all)</span></span><input type="file" name="files" multiple /></label>
							<div class="row">
								<button class="btn primary" name="then" value="wait" disabled={busy}>{busy ? 'Sending…' : 'Send'}</button>
								<button class="btn" name="then" value="close" disabled={busy}>Send and close</button>
							</div>
						</form>
					{:else}
						<form method="POST" action="?/note" class="form" use:enhance={submit}>
							<label class="field"><span>Note for staff <span class="hint">(never sent to {t.contact_email || 'the contact'})</span></span><textarea name="note" rows="4" required maxlength="5000"></textarea></label>
							<div><button class="btn primary" disabled={busy}>Add note</button></div>
						</form>
					{/if}
				</section>
			{:else}
				<p class="muted small">You can read this conversation. Replying needs officer access to {t.mailbox_address}.</p>
			{/if}
		</div>

		<aside class="side">
			<section class="card">
				<h2>Handling</h2>
				{#if data.canWork}
					<form method="POST" action="?/status" use:enhance={submit} class="form">
						<label class="field"><span>Status</span>
							<select name="status" onchange={autoSubmit} disabled={busy}>
								{#each ['open', 'pending', 'closed', 'spam'] as s (s)}<option value={s} selected={t.status === s}>{STATUS_LABEL[s]}</option>{/each}
							</select>
						</label>
						<noscript><button class="btn small">Save</button></noscript>
					</form>
					<form method="POST" action="?/assign" use:enhance={submit} class="form">
						<label class="field"><span>Assigned to</span>
							<select name="assignee" onchange={autoSubmit} disabled={busy}>
								<option value="">Nobody</option>
								{#each data.people as p (p.id)}<option value={p.id} selected={t.assigned_to === p.id}>{p.name || p.email}{p.id === data.me ? ' (me)' : ''}</option>{/each}
							</select>
						</label>
						{#if t.assigned_to !== data.me}<div><button class="linkish small" name="assignee" value="me" disabled={busy}>Assign to me</button></div>{/if}
					</form>
					<p class="small muted">Assigning someone emails them a link. They can open it even without access to {t.mailbox_address}.</p>
				{:else}
					<dl class="kv">
						<dt>Status</dt><dd>{STATUS_LABEL[t.status]}</dd>
						<dt>Assigned to</dt><dd>{t.assignee_name || t.assignee_email || 'Nobody'}</dd>
					</dl>
				{/if}
			</section>

			<section class="card">
				<h2>Member</h2>
				{#if data.member}
					<p><a href="/members/{data.member.id}">{data.member.first_name} {data.member.surname}</a><br /><span class="mono small muted">{data.member.member_no} · {data.member.category} · {label(data.member.status)}</span></p>
				{:else}
					<p class="small muted">No member has {t.contact_email || 'this address'} on file.</p>
				{/if}
				{#if data.canWork}
					<details class="disclosure">
						<summary class="small">{data.member ? 'Change' : 'Link to a member'}</summary>
						<form method="POST" action="?/member" use:enhance={submit} class="form">
							<label class="field"><span>Member number <span class="hint">(empty to unlink)</span></span><input name="member_no" maxlength="30" value={data.member?.member_no ?? ''} /></label>
							<div><button class="btn small" disabled={busy}>Save</button></div>
						</form>
					</details>
				{/if}
			</section>

			{#if data.others.length}
				<section class="card">
					<h2>Other conversations</h2>
					<ul class="others">
						{#each data.others as o (o.id)}
							<li><a href="/mail/{o.id}">{o.subject || '(no subject)'}</a> <span class="muted small">{when(o.last_message_at)} · {STATUS_LABEL[o.status]}</span></li>
						{/each}
					</ul>
				</section>
			{/if}

			{#if data.canWork && t.contact_email}
				<section class="card">
					{#if data.blocked}
						<form method="POST" action="?/unblock" use:enhance={submit}>
							<p class="small">{t.contact_email} is blocked.</p>
							<button class="btn small" disabled={busy}>Unblock sender</button>
						</form>
					{:else if t.status !== 'spam'}
						<details class="disclosure">
							<summary class="small">Spam or unwanted?</summary>
							<form method="POST" action="?/spam" use:enhance={submit} class="form">
								<label class="check small"><input type="checkbox" name="block" /> Also send future mail from {t.contact_email} to Spam</label>
								<div><button class="btn danger small" disabled={busy}>Move to Spam</button></div>
							</form>
						</details>
					{/if}
				</section>
			{/if}
		</aside>
	</div>
</div>

<style>
	.layout {
		display: grid;
		grid-template-columns: minmax(0, 1fr) 300px;
		gap: 20px;
		align-items: start;
	}
	.conversation {
		display: flex;
		flex-direction: column;
		gap: 12px;
		min-width: 0;
	}
	.side {
		display: flex;
		flex-direction: column;
		gap: 12px;
		position: sticky;
		top: 72px;
	}
	.msg {
		background: #fff;
		border: 1px solid var(--line);
		border-radius: var(--radius-md);
		padding: 14px 18px;
		min-width: 0;
	}
	.msg.out {
		border-left: 3px solid var(--blue);
	}
	.msg.note {
		background: #fff8e6;
		border-color: #f1dfaa;
	}
	.msg header {
		display: flex;
		justify-content: space-between;
		gap: 12px;
		flex-wrap: wrap;
		align-items: baseline;
	}
	.msg.folded {
		display: grid;
		grid-template-columns: auto minmax(0, 1fr) auto;
		gap: 12px;
		align-items: baseline;
		text-align: left;
		font: inherit;
		color: inherit;
		cursor: pointer;
		padding: 10px 18px;
	}
	.msg.folded:hover {
		background: #f7f8fa;
	}
	.from {
		min-width: 0;
		overflow-wrap: anywhere;
	}
	.ellipsis {
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.recips {
		margin: 2px 0 10px;
		overflow-wrap: anywhere;
	}
	.auth {
		margin-left: 8px;
		color: #2f7d4f;
	}
	.text {
		white-space: pre-wrap;
		overflow-wrap: anywhere;
		font-size: 14.5px;
		line-height: 1.55;
	}
	.note .text {
		margin-top: 6px;
	}
	iframe {
		width: 100%;
		height: 360px;
		border: 0;
		display: block;
		background: #fff;
	}
	.html-tools {
		margin-top: 6px;
		color: var(--muted);
	}
	.files {
		list-style: none;
		margin: 12px 0 0;
		padding: 10px 0 0;
		border-top: 1px solid var(--line);
		display: flex;
		flex-wrap: wrap;
		gap: 6px 18px;
		font-size: 13.5px;
	}
	.files li {
		display: flex;
		gap: 6px;
		overflow-wrap: anywhere;
	}
	.composer .tabs {
		margin: -4px 0 14px;
	}
	.row {
		display: flex;
		gap: 8px;
		flex-wrap: wrap;
	}
	.others {
		list-style: none;
		margin: 0;
		padding: 0;
		display: flex;
		flex-direction: column;
		gap: 8px;
		font-size: 14px;
	}
	.side .form {
		margin-bottom: 10px;
	}
	@media (max-width: 1000px) {
		.layout {
			grid-template-columns: 1fr;
		}
		.side {
			position: static;
			order: -1;
		}
	}
</style>
