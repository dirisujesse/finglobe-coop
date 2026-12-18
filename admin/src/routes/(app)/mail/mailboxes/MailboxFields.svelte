<script lang="ts">
	interface Box {
		address: string;
		name: string;
		purpose: string;
		receives: number;
		send_from: string;
		signature: string;
		forward_to: string;
		default_assignee: number | null;
		active: number;
	}
	let { box, people }: { box?: Box; people: { id: number; name: string; email: string }[] } = $props();
	// svelte-ignore state_referenced_locally
	let receives = $state(box ? Boolean(box.receives) : true);
</script>

<div class="form-grid">
	<label class="field"><span>Address <span class="hint">(what people write to)</span></span><input name="address" required maxlength="200" value={box?.address ?? ''} placeholder="loans@finglobecoop.com" /></label>
	<label class="field"><span>Display name <span class="hint">(the sender name in people’s inboxes)</span></span><input name="name" required maxlength="120" value={box?.name ?? ''} placeholder="Loans from FinGlobe Cooperative" /></label>
	<label class="field"><span>Send from <span class="hint">(on a domain set up for Email Sending)</span></span><input name="send_from" required maxlength="200" value={box?.send_from ?? ''} placeholder="loans@mail.finglobecoop.com" /></label>
	<label class="field"><span>Purpose <span class="hint">(shown to staff)</span></span><input name="purpose" maxlength="300" value={box?.purpose ?? ''} /></label>
</div>
<label class="check"><input type="checkbox" name="receives" bind:checked={receives} /> Receives email <span class="hint">(off = send-only: incoming mail is refused)</span></label>
{#if receives}
	<div class="form-grid">
		<label class="field"><span>Assign new conversations to</span>
			<select name="default_assignee">
				<option value="">Nobody (staff pick them up)</option>
				{#each people as p (p.id)}<option value={p.id} selected={box?.default_assignee === p.id}>{p.name || p.email}</option>{/each}
			</select>
		</label>
		<label class="field"><span>Also forward a copy to <span class="hint">(optional, a verified Email Routing destination)</span></span><input name="forward_to" maxlength="400" value={box?.forward_to ?? ''} placeholder="e.g. a Gmail inbox" /></label>
	</div>
{/if}
<label class="field"><span>Signature <span class="hint">(added under every email; empty = the sender’s name, “FinGlobe Cooperative” and the address)</span></span><textarea name="signature" rows="3" maxlength="1000">{box?.signature ?? ''}</textarea></label>
<label class="check"><input type="checkbox" name="active" checked={box ? Boolean(box.active) : true} /> Active</label>
