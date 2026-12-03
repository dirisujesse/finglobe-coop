<script lang="ts">
	import { enhance } from '$app/forms';
	import { nairaPlain } from '#lib/backoffice.ts';

	interface Props {
		member?: Record<string, string | number> | null;
		banks: readonly string[];
		relationships: readonly string[];
		today: string;
		submitLabel: string;
		message?: string;
	}
	let { member = null, banks, relationships, today, submitLabel, message }: Props = $props();
	const v = (k: string) => (member?.[k] ?? '') as string;
	let busy = $state(false);
</script>

<form
	method="POST"
	class="form"
	use:enhance={() => {
		busy = true;
		return async ({ update }) => {
			await update({ reset: false });
			busy = false;
		};
	}}
>
	<section class="card">
		<h2>Membership</h2>
		<div class="form-grid">
			<label class="field"><span>Category</span>
				<select name="category" required>
					<option value="Investor" selected={v('category') === 'Investor'}>Investor (nominal)</option>
					<option value="Cooperator" selected={v('category') === 'Cooperator'}>Cooperator (active)</option>
				</select>
			</label>
			<label class="field"><span>Joining date</span><input type="date" name="joined_on" value={v('joined_on') || today} max={today} required /></label>
			<label class="field"><span>Agreed monthly savings (₦)</span><input name="monthly_savings" inputmode="decimal" value={member ? nairaPlain(Number(member.monthly_savings ?? 0)) : ''} placeholder="20000" /></label>
		</div>
	</section>
	<section class="card">
		<h2>Personal details</h2>
		<div class="form-grid">
			<label class="field"><span>Surname</span><input name="surname" value={v('surname')} required /></label>
			<label class="field"><span>First name</span><input name="first_name" value={v('first_name')} required /></label>
			<label class="field"><span>Other names</span><input name="other_names" value={v('other_names')} /></label>
			<label class="field"><span>Email</span><input name="email" type="email" value={v('email')} /></label>
			<label class="field"><span>Phone / WhatsApp</span><input name="phone" type="tel" value={v('phone')} required /></label>
			<label class="field"><span>Other phone(s)</span><input name="other_phone" value={v('other_phone')} /></label>
		</div>
		<label class="field"><span>Address</span><input name="address" value={v('address')} /></label>
	</section>
	<section class="card">
		<h2>Bank account for payouts</h2>
		<div class="form-grid">
			<label class="field"><span>Bank</span>
				<select name="bank_name">
					<option value="">—</option>
					{#each banks as b (b)}<option selected={v('bank_name') === b}>{b}</option>{/each}
				</select>
			</label>
			<label class="field"><span>Account number</span><input name="account_number" inputmode="numeric" maxlength="10" value={v('account_number')} class="mono" /></label>
			<label class="field"><span>Account name</span><input name="account_name" value={v('account_name')} /></label>
		</div>
	</section>
	<section class="card">
		<h2>Next of kin</h2>
		<div class="form-grid">
			<label class="field"><span>Name</span><input name="nok_name" value={v('nok_name')} /></label>
			<label class="field"><span>Relationship</span>
				<select name="nok_relationship">
					<option value="">—</option>
					{#each relationships as r (r)}<option selected={v('nok_relationship') === r}>{r}</option>{/each}
				</select>
			</label>
			<label class="field"><span>Phone</span><input name="nok_phone" value={v('nok_phone')} /></label>
			<label class="field"><span>Email</span><input name="nok_email" type="email" value={v('nok_email')} /></label>
		</div>
		<label class="field"><span>Address</span><input name="nok_address" value={v('nok_address')} /></label>
	</section>
	<section class="card">
		<label class="field"><span>Internal notes</span><textarea name="notes">{v('notes')}</textarea></label>
	</section>
	{#if message}<div class="alert" role="alert">{message}</div>{/if}
	<div><button class="btn primary" disabled={busy}>{submitLabel}</button></div>
</form>
