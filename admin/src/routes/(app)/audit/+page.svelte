<script lang="ts">
	import { fmtDateTime } from '#lib/backoffice.ts';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	/** Plain-language descriptions of logged actions. */
	const LABELS: Record<string, string> = {
		'login.code_sent': 'asked for a sign-in code',
		'login.code_failed': 'entered a wrong or expired sign-in code',
		'login.unknown_email': 'Sign-in attempt with an address that has no access',
		'login.2fa_failed': 'entered a wrong two-factor code',
		'login.success': 'signed in',
		logout: 'signed out',
		'staff.add': 'added a staff member',
		'staff.update': 'changed a staff member’s role or access',
		'staff.reset_2fa': 'reset a staff member’s two-factor sign-in',
		'settings.update': 'changed the settings',
		'accounts.add': 'added an account to the chart of accounts',
		'accounts.toggle': 'retired or restored an account',
		'applications.import': 'checked Firestore for new applications',
		'application.approve': 'approved an application',
		'application.reject': 'rejected an application',
		'member.create': 'added a member',
		'member.update': 'edited a member’s details',
		'member.status': 'changed a member’s status',
		'savings.deposit': 'recorded a savings deposit',
		'savings.withdrawal': 'recorded a savings withdrawal',
		'shares.purchase': 'recorded a share purchase',
		'shares.redemption': 'recorded a share redemption',
		'fee.received': 'recorded a fee',
		'investment.open': 'placed an investment',
		'investment.liquidate': 'liquidated an investment',
		'investment.rollover': 'rolled over an investment',
		'loan.disburse': 'disbursed a loan',
		'loan.repayment': 'recorded a loan repayment',
		'books.cashbook': 'recorded income or an expense',
		'books.journal': 'posted a manual journal',
		'books.reverse': 'reversed a voucher',
		'books.export': 'exported the books to CSV',
		'account.name': 'updated their name',
		'account.2fa_start': 'started setting up two-factor sign-in',
		'account.2fa_enable': 'turned on two-factor sign-in',
		'account.2fa_cancel': 'cancelled two-factor setup',
		'account.2fa_disable': 'turned off two-factor sign-in',
		'account.recovery_regenerate': 'made new recovery codes',
		'account.signout_others': 'signed out their other devices',
		'onboarding.dismiss': 'hid the getting-started checklist'
	};
	const SECURITY = new Set(['login.code_failed', 'login.unknown_email', 'login.2fa_failed', 'staff.reset_2fa', 'account.2fa_disable']);

	/** Turns "member 3 · voucher 12" style targets into links. */
	function links(target: string) {
		return target
			.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!)
			.replace(/\bvoucher #?(\d+)/g, '<a href="/books/$1">voucher #$1</a>')
			.replace(/#(\d+)\b(?![^<]*<\/a>)/g, '<a href="/books/$1">#$1</a>')
			.replace(/\bmember (\d+)/g, '<a href="/members/$1">member $1</a>')
			.replace(/\bloan (\d+)/g, '<a href="/loans/$1">loan $1</a>')
			.replace(/\binvestment (\d+)/g, '<a href="/investments/$1">investment $1</a>')
			.replace(/\b(FG-\d{4}-[A-Z0-9]{6})\b/g, '<a href="/applications/$1">$1</a>');
	}
</script>

<svelte:head><title>Audit log | FinGlobe back office</title></svelte:head>

<div class="stack">
	<div class="page-head">
		<div><h1>Audit log</h1><p class="muted small">Sign-ins and every change made in the back office (latest 300).</p></div>
		<form method="GET" class="filters"><input name="q" value={data.q} placeholder="Filter by action, target or email" aria-label="Filter the audit log" style="width: 280px" /></form>
	</div>
	<div class="card flush">
		<div class="table-wrap">
			<table class="data">
				<thead><tr><th>When</th><th>What happened</th><th>Details</th><th>IP address</th></tr></thead>
				<tbody>
					{#each data.rows as r (r.id)}
						{@const label = LABELS[r.action]}
						<tr class:security={SECURITY.has(r.action)}>
							<td class="small nowrap">{fmtDateTime(r.at)}</td>
							<td>
								{#if r.email && label && !label.startsWith('Sign-in attempt')}<b>{r.name || r.email}</b> {label}{:else}{label ?? r.action}{/if}
							</td>
							<td class="small">{@html links(r.target ?? '')}</td>
							<td class="small muted mono">{r.ip}</td>
						</tr>
					{:else}
						<tr><td colspan="4" class="empty">Nothing yet.</td></tr>
					{/each}
				</tbody>
			</table>
		</div>
	</div>
</div>

<style>
	.nowrap {
		white-space: nowrap;
	}
	tr.security td:nth-child(2) {
		color: var(--red-dark);
	}
</style>
