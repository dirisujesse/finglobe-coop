<script lang="ts">
	import { enhance } from '$app/forms';
	import { page } from '$app/state';
	import AuthCard from '../AuthCard.svelte';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
	let busy = $state(false);
	const next = $derived(page.url.searchParams.get('next'));
</script>

<svelte:head><title>Two-factor check | FinGlobe back office</title></svelte:head>

<AuthCard title="Two-factor check" intro={`Enter the 6-digit code from your authenticator app for ${data.email}.`}>
	<form
		method="POST"
		action={`?/verify${next ? `&next=${encodeURIComponent(next)}` : ''}`}
		class="form"
		use:enhance={() => {
			busy = true;
			return async ({ update }) => {
				await update();
				busy = false;
			};
		}}
	>
		<label class="field">
			<span>Authenticator code</span>
			<!-- svelte-ignore a11y_autofocus -->
			<input name="code" autocomplete="one-time-code" required autofocus maxlength="12" class="mono" style="font-size: 20px; letter-spacing: 0.2em" />
			<span class="hint">Lost your phone? Enter one of your recovery codes instead (e.g. abcd-2345).</span>
		</label>
		{#if form?.message}<div class="alert" role="alert">{form.message}</div>{/if}
		<button class="btn primary" disabled={busy}>{busy ? 'Checking…' : 'Continue'}</button>
	</form>
	<form method="POST" action="?/cancel" style="font-size: 13.5px"><button class="linkish">Cancel and sign out</button></form>
</AuthCard>
