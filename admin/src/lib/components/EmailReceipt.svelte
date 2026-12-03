<script lang="ts">
	/** "Email a receipt" tick box for transaction forms. Hidden when the member has no email address. */
	let { email }: { email: string | null | undefined } = $props();
</script>

{#if email}
	<label class="check"><input type="checkbox" name="email_receipt" checked /> Email a receipt to {email}</label>
{:else}
	<p class="muted small">No email address on file, so no receipt will be emailed. You can print one from the voucher.</p>
{/if}
