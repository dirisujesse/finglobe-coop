<script lang="ts">
	import { enhance } from '$app/forms';
	import { page } from '$app/state';
	import AuthCard from '../AuthCard.svelte';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
	let busy = $state(false);
	// Keep the page the person was heading to through the form posts.
	const next = $derived(page.url.searchParams.get('next'));
	const withNext = (action: string) => `?/${action}${next ? `&next=${encodeURIComponent(next)}` : ''}`;
</script>

<svelte:head><title>Enter your code | FinGlobe back office</title></svelte:head>

<AuthCard title="Check your email" intro={`If ${data.email} has back-office access, a 6-digit code is on its way. It expires in ${data.minutes} minutes.`}>
	<form
		method="POST"
		action={withNext('verify')}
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
			<span>Sign-in code</span>
			<!-- svelte-ignore a11y_autofocus -->
			<input name="code" inputmode="numeric" autocomplete="one-time-code" pattern="[0-9 ]{'{6,7}'}" maxlength="7" required autofocus class="mono" style="font-size: 20px; letter-spacing: 0.3em" />
		</label>
		{#if form?.message}<div class="alert" role="alert">{form.message}</div>{/if}
		{#if form && 'resent' in form}<div class="alert ok">A new code has been sent.</div>{/if}
		<button class="btn primary" disabled={busy}>{busy ? 'Checking…' : 'Sign in'}</button>
	</form>
	<div style="display: flex; justify-content: space-between; gap: 12px; font-size: 13.5px">
		<form method="POST" action={withNext('resend')} use:enhance><button class="linkish">Send a new code</button></form>
		<a href="/admin/login">Use a different email</a>
	</div>
</AuthCard>
