<script lang="ts">
	/** Confirmation after a transaction: voucher link, receipt link, and whether the receipt was emailed. */
	let { form }: { form: unknown } = $props();
	const r = $derived(
		form && typeof form === 'object' && 'entryId' in form ? (form as { entryId: number; emailedTo?: string; emailError?: string }) : null
	);
</script>

{#if r}
	<div class="alert ok" role="status">
		Recorded as voucher <a href="/books/{r.entryId}">#{r.entryId}</a>.
		{#if r.emailedTo}Receipt emailed to {r.emailedTo}.{/if}
		<a href="/books/{r.entryId}/receipt">View receipt</a>
	</div>
	{#if r.emailError}<div class="alert" role="alert">{r.emailError}</div>{/if}
{/if}
