import { syncApplications } from '#lib/server/backoffice/applications.ts';
import { getDb, today } from '#lib/server/db/index.ts';
import { dashboard, monthlyCashflow, savingsTrend } from '#lib/server/books/reports.ts';
import { getSettings, saveSettings } from '#lib/server/settings.ts';
import { action } from '#lib/server/backoffice/forms.ts';
import { can } from '#lib/server/auth/guard.ts';
import { savingsArrears } from '#lib/server/backoffice/arrears.ts';
import { requestCounts } from '#lib/server/backoffice/loanRequests.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals }) => {
	const db = await getDb();
	await syncApplications(db);
	const d = today();
	const staff = locals.staff!;
	const [arrears, requests, stats, cashflow, savings, settings, recentRes, setup] = await Promise.all([
		savingsArrears(db, d),
		requestCounts(db),
		dashboard(db, d),
		monthlyCashflow(db, d),
		savingsTrend(db, d),
		getSettings(db),
		db
			.prepare(
				`SELECT e.id, e.entry_date, e.type, e.memo, e.reversed_by, m.id AS member_id, m.first_name, m.surname,
					(SELECT SUM(debit) FROM journal_lines WHERE entry_id = e.id) AS amount
				 FROM journal_entries e LEFT JOIN members m ON m.id = e.member_id ORDER BY e.id DESC LIMIT 8`
			)
			.all<{ id: number; entry_date: string; type: string; memo: string; reversed_by: number | null; member_id: number | null; first_name: string | null; surname: string | null; amount: number }>(),
		db
			.prepare(
				`SELECT
					(SELECT COUNT(*) FROM staff WHERE active = 1) AS staff,
					(SELECT COUNT(*) FROM members) AS members,
					(SELECT COUNT(*) FROM journal_lines l JOIN accounts a ON a.code = l.account WHERE a.is_cash = 1) AS cash_lines,
					(SELECT value FROM settings WHERE key = 'settings_reviewed') AS reviewed,
					(SELECT value FROM settings WHERE key = 'onboarding_dismissed') AS dismissed`
			)
			.first<{ staff: number; members: number; cash_lines: number; reviewed: string | null; dismissed: string | null }>()
	]);
	const isAdmin = can(staff, 'admin');
	const checklist = [
		{ done: staff.totpEnabled, label: 'Turn on two-factor sign-in for your account', href: '/account' },
		...(isAdmin
			? [
					{ done: (setup?.staff ?? 0) > 1, label: 'Add your colleagues as staff', href: '/staff' },
					{ done: setup?.reviewed === '1', label: 'Check interest rates, fees and limits', href: '/settings' }
				]
			: []),
		{ done: (setup?.members ?? 0) > 0, label: 'Bring in your existing members and their balances', href: isAdmin ? '/import' : '/members/new' },
		{ done: (setup?.cash_lines ?? 0) > 0, label: 'Record your opening cash and bank balances', href: isAdmin ? '/import?tab=cash' : '/books/new' }
	];
	return {
		today: d,
		stats,
		cashflow,
		savings,
		recent: recentRes.results,
		requests,
		behind: { count: arrears.rows.filter((r) => r.arrears > 0).length, total: arrears.rows.reduce((t, r) => t + r.arrears, 0) },
		chargeBp: settings.early_liquidation_charge_bp,
		checklist: setup?.dismissed === '1' || checklist.every((c) => c.done) ? null : checklist,
		canDismiss: isAdmin
	};
};

export const actions: Actions = {
	dismiss: (event) =>
		action(event, 'admin', 'onboarding.dismiss', async ({ db }) => {
			await saveSettings(db, { onboarding_dismissed: '1' });
		})
};
