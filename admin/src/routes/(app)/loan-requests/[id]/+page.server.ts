import { error } from '@sveltejs/kit';
import { getDb, today } from '#lib/server/db/index.ts';
import { can } from '#lib/server/auth/guard.ts';
import { action } from '#lib/server/backoffice/forms.ts';
import { cashAccounts } from '#lib/server/backoffice/members.ts';
import { savingsArrears } from '#lib/server/backoffice/arrears.ts';
import { assess, canDecide, cancelRequest, decide, getRequest, payOut } from '#lib/server/backoffice/loanRequests.ts';
import { recorded } from '#lib/server/backoffice/receipts.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ params, locals }) => {
	const db = await getDb();
	const req = await getRequest(db, Number(params.id));
	if (!req) error(404, 'Loan request not found');
	const d = today();
	const [figures, arrears, cash, decider] = await Promise.all([
		assess(db, req),
		savingsArrears(db, d, req.member_id),
		cashAccounts(db),
		canDecide(db, req, locals.staff!)
	]);
	return {
		req,
		figures,
		arrears: arrears.rows[0] ?? null,
		cash,
		today: d,
		decider,
		canPay: can(locals.staff, 'officer')
	};
};

const target = (_: unknown, ctx: { params: Record<string, string> }) => `request ${ctx.params.id}`;

export const actions: Actions = {
	approve: (e) =>
		action(e, 'admin', 'loan.request.approve', async ({ db, form, staff, params }) => {
			await decide(db, Number(params.id), staff, true, form.str('note', 500));
		}, target),
	decline: (e) =>
		action(e, 'admin', 'loan.request.decline', async ({ db, form, staff, params }) => {
			await decide(db, Number(params.id), staff, false, form.str('note', 500));
		}, target),
	cancel: (e) =>
		action(e, 'officer', 'loan.request.cancel', async ({ db, form, staff, params }) => {
			await cancelRequest(db, Number(params.id), form.required('note', 'A reason'), staff.staffId);
		}, target),
	pay: (e) =>
		action(
			e,
			'officer',
			'loan.request.pay',
			async ({ db, form, staff, params }) =>
				recorded(
					db,
					form,
					await payOut(db, Number(params.id), {
						via: form.required('via', 'Paid from'),
						date: form.date('date'),
						reference: form.str('reference', 120),
						staffId: staff.staffId
					})
				),
			(r, ctx) => `request ${ctx.params.id} · voucher ${r.entryId}`
		)
};
