<script lang="ts">
	import { enhance } from '$app/forms';
	import { badge, fmtDate, fmtDateTime } from '#lib/backoffice.ts';
	import { formatNaira } from '#lib/registration.ts';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
	const a = $derived(data.app);
	const d = $derived(a.doc);
	const amount = (n: number | null | undefined) => (n ? formatNaira(n) : '—');
	let busy = $state(false);
	const submitting = () => {
		busy = true;
		return async ({ update }: { update: () => Promise<void> }) => {
			await update();
			busy = false;
		};
	};
</script>

<svelte:head><title>{a.full_name} | Applications | FinGlobe back office</title></svelte:head>

<div class="stack">
	<div class="page-head">
		<div>
			<div class="crumbs"><a href="/admin/applications">Applications</a> / <span class="mono">{a.ref}</span></div>
			<h1>{a.full_name}</h1>
			<p class="muted">{a.category} application · submitted {fmtDateTime(a.created_at)} · <span class={badge(a.status)}>{a.status}</span></p>
		</div>
		{#if data.member}<a class="btn primary" href="/admin/members/{data.member.id}">Open member {data.member.member_no}</a>{/if}
	</div>

	{#if form?.message}<div class="alert" role="alert">{form.message}</div>{/if}
	{#if a.status !== 'pending'}
		<div class="alert info">
			{a.status === 'approved' ? 'Approved' : 'Rejected'} by {a.reviewed_by_email ?? 'staff'} on {fmtDateTime(a.reviewed_at)}{a.review_note ? `: “${a.review_note}”` : '.'}
		</div>
	{/if}

	<div class="cols">
		<section class="card">
			<h2>Applicant</h2>
			<div style="display: flex; gap: 16px; align-items: flex-start">
				{#if a.photo_path}
					<img src="/admin/applications/{a.ref}/photo" alt="Passport photograph of {a.full_name}" width="96" height="128" style="object-fit: cover; border-radius: var(--radius-sm); border: 1px solid var(--line); flex: none" />
				{/if}
				<dl class="kv" style="flex: 1">
					<dt>Email</dt><dd><a href="mailto:{d.applicant.email}">{d.applicant.email}</a></dd>
					<dt>WhatsApp</dt><dd><a href="https://wa.me/{d.applicant.whatsapp.replace(/\D/g, '').replace(/^0/, '234')}">{d.applicant.whatsapp}</a></dd>
					{#if d.applicant.otherPhone}<dt>Other phone</dt><dd>{d.applicant.otherPhone}</dd>{/if}
					<dt>Prefers</dt><dd>{d.applicant.preferredChannel}</dd>
					<dt>Address</dt><dd>{d.applicant.address}</dd>
				</dl>
			</div>
			{#if !a.photo_path && d.passportPhoto}<p class="muted small">A photo was provided but couldn’t be stored ({d.passportPhoto.reason ?? 'unknown reason'}).</p>{/if}
		</section>

		<section class="card">
			<h2>Financial</h2>
			<dl class="kv">
				<dt>Sources of funds</dt><dd>{[...(d.financial.sourcesOfFunds ?? []), d.financial.otherSource].filter(Boolean).join(', ') || '—'}</dd>
				<dt>Bank</dt><dd>{d.financial.bank.name}</dd>
				<dt>Account number</dt><dd class="mono">{d.financial.bank.accountNumber}</dd>
				<dt>Account name</dt><dd>{d.financial.bank.accountName}</dd>
			</dl>
		</section>

		<section class="card">
			<h2>Requested plan</h2>
			<dl class="kv">
				{#if d.plans.investment}
					<dt>Investment</dt><dd>{amount(d.plans.investment.amount)} · {d.plans.investment.tenure}<div class="muted small">{d.plans.investment.liquidation}{d.plans.investment.commencementDate ? ` · from ${fmtDate(d.plans.investment.commencementDate)}` : ''}</div></dd>
				{/if}
				{#if d.plans.savings}
					<dt>Monthly savings</dt><dd>{amount(d.plans.savings.monthlyAmount)} · {d.plans.savings.tenure}<div class="muted small">{d.plans.savings.liquidation}{d.plans.savings.commencementDate ? ` · from ${fmtDate(d.plans.savings.commencementDate)}` : ''}</div></dd>
				{/if}
				{#if d.plans.shareholding}
					<dt>Shareholding</dt><dd>{amount(d.plans.shareholding.amount)}</dd>
				{/if}
			</dl>
		</section>

		<section class="card">
			<h2>Next of kin</h2>
			<dl class="kv">
				<dt>Name</dt><dd>{d.nextOfKin.name}{d.nextOfKin.relationship ? ` (${d.nextOfKin.relationship})` : ''}</dd>
				<dt>Phone</dt><dd>{d.nextOfKin.phone}</dd>
				{#if d.nextOfKin.email}<dt>Email</dt><dd>{d.nextOfKin.email}</dd>{/if}
				<dt>Address</dt><dd>{d.nextOfKin.address}</dd>
			</dl>
			<p class="muted small">Signed “{d.declaration.signature}” on {fmtDateTime(d.declaration.signedAt)}, accepting all {d.declaration.statements?.length ?? 5} declarations.</p>
		</section>
	</div>

	{#if a.status === 'pending' && data.canReview}
		<div class="cols">
			<section class="card">
				<h2>Approve</h2>
				<p class="muted small">Creates the member record with these details. Then record their payments (registration fee, savings, investment, shares) from the member page.</p>
				<form method="POST" action="?/approve" class="form" use:enhance={submitting}>
					<div class="form-grid">
						<label class="field"><span>Joining date</span><input type="date" name="joined_on" value={data.today} max={data.today} required /></label>
					</div>
					<label class="field"><span>Note <span class="hint">(optional)</span></span><input name="note" maxlength="500" /></label>
					<div><button class="btn primary" disabled={busy}>Approve and create member</button></div>
				</form>
			</section>
			<section class="card">
				<h2>Reject</h2>
				<form method="POST" action="?/reject" class="form" use:enhance={submitting}>
					<label class="field"><span>Reason</span><textarea name="note" required maxlength="500" placeholder="Shown in the audit trail; tell the applicant yourself."></textarea></label>
					<div><button class="btn danger" disabled={busy}>Reject application</button></div>
				</form>
			</section>
		</div>
	{/if}
</div>
