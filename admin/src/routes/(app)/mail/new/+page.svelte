<script lang="ts">
	import { enhance } from '$app/forms';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
	let busy = $state(false);
	// svelte-ignore state_referenced_locally
	let box = $state(data.selected);
	const mb = $derived(data.mailboxes.find((m) => m.id === Number(box)));
</script>

<svelte:head><title>New email | Mail | FinGlobe back office</title></svelte:head>

<div class="stack narrow">
	<div class="page-head">
		<div>
			<div class="crumbs"><a href="/mail">Mail</a> / New email</div>
			<h1>New email</h1>
			{#if data.member}<p class="muted">To member <a href="/members/{data.member.id}">{data.member.first_name} {data.member.surname}</a> <span class="mono small">{data.member.member_no}</span></p>{/if}
		</div>
	</div>

	{#if form?.message}<div class="alert" role="alert">{form.message}</div>{/if}

	{#if !data.mailboxes.length}
		<div class="alert info">You can’t send from any mailbox yet. An administrator can give you access under Mail → Mailboxes.</div>
	{:else}
		<section class="card">
			<form
				method="POST"
				class="form"
				enctype="multipart/form-data"
				use:enhance={() => {
					busy = true;
					return async ({ update }) => {
						await update({ reset: false });
						busy = false;
					};
				}}
			>
				{#if data.member}<input type="hidden" name="member" value={data.member.id} />{/if}
				<label class="field"><span>From</span>
					<select name="mailbox" bind:value={box}>
						{#each data.mailboxes as m (m.id)}<option value={m.id}>{m.name} &lt;{m.address}&gt;{m.receives ? '' : ' (send-only)'}</option>{/each}
					</select>
				</label>
				{#if mb}
					<p class="small muted hint-line">
						{#if mb.receives}Replies come back to {mb.address} and continue this conversation.{:else}{mb.address} is send-only: replies are refused, so say how to reach you in the email.{/if}
						{#if mb.send_from !== mb.address} Sent as {mb.send_from}.{/if}
					</p>
				{/if}
				<label class="field"><span>To <span class="hint">(separate several with commas)</span></span><input name="to" required maxlength="2000" value={data.to} autocomplete="off" /></label>
				<label class="field"><span>Cc <span class="hint">(optional)</span></span><input name="cc" maxlength="2000" autocomplete="off" /></label>
				<label class="field"><span>Subject</span><input name="subject" required maxlength="300" /></label>
				<label class="field"><span>Message</span><textarea name="body" rows="12" required maxlength="50000"></textarea></label>
				<p class="small muted hint-line">Shows as “{mb?.name}” in their inbox. Signed with: {mb?.signature ? mb.signature.split('\n')[0] + (mb.signature.includes('\n') ? '…' : '') : `${data.name || 'The FinGlobe team'}, FinGlobe Cooperative · ${mb?.address ?? ''}`}</p>
				<label class="field"><span>Attachments <span class="hint">(up to 10 files, 15 MB in all)</span></span><input type="file" name="files" multiple /></label>
				<div><button class="btn primary" disabled={busy}>{busy ? 'Sending…' : 'Send'}</button></div>
			</form>
		</section>
	{/if}
</div>

<style>
	.narrow {
		max-width: 820px;
	}
	.hint-line {
		margin-top: -6px;
	}
</style>
