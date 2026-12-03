<script lang="ts">
	import { enhance } from '$app/forms';
	import { nairaPlain } from '#lib/backoffice.ts';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
	const s = $derived(data.settings);
</script>

<svelte:head><title>Settings | FinGlobe back office</title></svelte:head>

<div class="stack">
	<div class="page-head"><div><h1>Settings</h1><p class="muted small">Defaults for new transactions. Changing a rate doesn’t alter existing loans or investments.</p></div></div>
	{#if form?.message}<div class="alert" role="alert">{form.message}</div>{/if}
	{#if form?.ok}<div class="alert ok">Settings saved.</div>{/if}
	<form method="POST" class="stack" use:enhance={() => async ({ update }) => update({ reset: false })}>
		<section class="card">
			<h2>Investments</h2>
			<div class="form-grid">
				<label class="field"><span>Interest rate (% p.a.)</span><input name="investment_rate" inputmode="decimal" value={s.investment_rate_bp / 100} required /></label>
				<label class="field"><span>Early liquidation charge (% of accrued interest)</span><input name="early_charge" inputmode="decimal" value={s.early_liquidation_charge_bp / 100} required /></label>
			</div>
		</section>
		<section class="card">
			<h2>Loans</h2>
			<div class="form-grid">
				<label class="field"><span>Flat interest rate (% p.a.)</span><input name="loan_rate" inputmode="decimal" value={s.loan_rate_bp / 100} required /></label>
				<label class="field"><span>Loan limit (% of savings + shares)</span><input name="loan_limit" inputmode="decimal" value={s.loan_limit_percent} required /><span class="hint">100% matches the bye-law: loans never exceed contributions.</span></label>
			</div>
			<label class="check"><input type="checkbox" name="require_loan_approval" checked={s.require_loan_approval} /> Loans need an administrator’s approval before they are paid out</label>
			<p class="muted small">Officers record a loan request; an administrator other than the person who recorded it approves or declines it; then the money is paid out.</p>
		</section>
		<section class="card">
			<h2>Membership</h2>
			<div class="form-grid">
				<label class="field"><span>Registration fee (₦)</span><input name="registration_fee" inputmode="decimal" value={nairaPlain(s.registration_fee)} /></label>
				<label class="field"><span>Minimum monthly savings (₦)</span><input name="min_monthly_savings" inputmode="decimal" value={nairaPlain(s.min_monthly_savings)} /></label>
				<label class="field"><span>Minimum shareholding (₦)</span><input name="min_shareholding" inputmode="decimal" value={nairaPlain(s.min_shareholding)} /></label>
				<label class="field"
					><span>Count savings arrears from</span><input type="date" name="savings_tracking_from" value={s.savings_tracking_from} />
					<span class="hint">Months before this aren’t counted as missed. Leave empty to start from the first transaction in the books.</span></label
				>
			</div>
		</section>
		<section class="card">
			<h2>Security</h2>
			<label class="check"><input type="checkbox" name="require_2fa" checked={s.require_2fa} /> Require two-factor authentication for all staff</label>
			<p class="muted small">Staff without it will be asked to set it up the next time they sign in.</p>
		</section>
		<div><button class="btn primary">Save settings</button></div>
	</form>
</div>
