import { error } from '@sveltejs/kit';
import { getDb, today } from '#lib/server/db/index.ts';
import { liquidateInvestment, liquidationQuote, rolloverInvestment, termInterest } from '#lib/server/books/ops.ts';
import { isDate } from '#lib/server/books/dates.ts';
import { action } from '#lib/server/backoffice/forms.ts';
import { cashAccounts } from '#lib/server/backoffice/members.ts';
import { getSettings } from '#lib/server/settings.ts';
import { can } from '#lib/server/auth/guard.ts';
import { recorded } from '#lib/server/backoffice/receipts.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ params, locals, url }) => {
	const db = await getDb();
	const inv = await db
		.prepare('SELECT i.*, m.member_no, m.first_name, m.surname, m.email FROM investments i JOIN members m ON m.id = i.member_id WHERE i.id = ?')
		.bind(Number(params.id))
		.first<{ id: number; member_id: number; member_no: string; first_name: string; surname: string; email: string; principal: number; rate_bp: number; tenure_months: number; start_date: string; maturity_date: string; status: string; closed_on: string | null; interest_paid: number; rolled_into: number | null; liquidation_preference: string }>();
	if (!inv) error(404, 'Investment not found');
	const d = today();
	const quoteDate = isDate(url.searchParams.get('on')) ? url.searchParams.get('on')! : d;
	const { early_liquidation_charge_bp } = await getSettings(db);
	const { results: entries } = await db
		.prepare('SELECT DISTINCT e.id, e.entry_date, e.type, e.memo, e.reversed_by FROM journal_entries e JOIN journal_lines l ON l.entry_id = e.id WHERE l.investment_id = ? ORDER BY e.entry_date, e.id')
		.bind(inv.id)
		.all<{ id: number; entry_date: string; type: string; memo: string; reversed_by: number | null }>();
	return {
		inv,
		full: termInterest(inv.principal, inv.rate_bp, inv.tenure_months),
		quote: liquidationQuote(inv, quoteDate, early_liquidation_charge_bp),
		quoteDate,
		chargeBp: early_liquidation_charge_bp,
		entries,
		cash: await cashAccounts(db),
		today: d,
		canRecord: can(locals.staff, 'officer')
	};
};

export const actions: Actions = {
	liquidate: (event) =>
		action(event, 'officer', 'investment.liquidate', async ({ db, form, staff, params }) =>
			recorded(db, form, await liquidateInvestment(db, {
				investmentId: Number(params.id),
				via: form.required('via', 'Paid from'),
				date: form.date('date'),
				reference: form.str('reference', 120),
				memo: form.str('memo', 300),
				staffId: staff.staffId
			})
		), (r, ctx) => `investment ${ctx.params.id} · voucher ${r.entryId}`),
	rollover: (event) =>
		action(event, 'officer', 'investment.rollover', async ({ db, form, staff, params }) => ({
			entryId: await rolloverInvestment(db, {
				investmentId: Number(params.id),
				tenureMonths: form.int('tenure', 'Tenure'),
				date: form.date('date'),
				memo: form.str('memo', 300),
				staffId: staff.staffId
			})
		}), (r, ctx) => `investment ${ctx.params.id} · voucher ${r.entryId}`)
};
