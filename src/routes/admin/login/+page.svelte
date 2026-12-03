<script lang="ts">
	import { enhance } from '$app/forms';
	import AuthCard from './AuthCard.svelte';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
	let busy = $state(false);
</script>

<svelte:head><title>Sign in | FinGlobe back office</title></svelte:head>

<AuthCard title="Sign in" intro={`Enter your @${data.domain} email address and we’ll send you a one-time code.`}>
	<form
		method="POST"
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
			<span>Work email</span>
			<input name="email" type="email" required autocomplete="email" placeholder={`you@${data.domain}`} {...form?.email ? { value: form.email } : {}} />
		</label>
		{#if form?.message}<div class="alert" role="alert">{form.message}</div>{/if}
		<button class="btn primary" disabled={busy}>{busy ? 'Sending…' : 'Email me a code'}</button>
	</form>
</AuthCard>
