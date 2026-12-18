import { error } from '@sveltejs/kit';
import { getDb, today } from '#lib/server/db/index.ts';
import { action, InputError, type Form } from '#lib/server/backoffice/forms.ts';
import { cashAccounts, getMember, incomeAccounts } from '#lib/server/backoffice/members.ts';
import { loanBook, memberPosition } from '#lib/server/books/reports.ts';
import {
	disburseLoan,
	feeReceived,
	loanCapacity,
	openInvestment,
	savingsDeposit,
	savingsWithdrawal,
	shareRedemption,
	sharePurchase
} from '#lib/server/books/ops.ts';
import { getSettings } from '#lib/server/settings.ts';
import { recorded } from '#lib/server/backoffice/receipts.ts';
import { createRequest } from '#lib/server/backoffice/loanRequests.ts';
import { savingsArrears } from '#lib/server/backoffice/arrears.ts';
import { can } from '#lib/server/auth/guard.ts';
import { scopeOf } from '#lib/server/mail/common.ts';
import { memberThreads } from '#lib/server/mail/threads.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ params, locals }) => {
	const db = await getDb();
	const id = Number(params.id);
	const member = await getMember(db, id);
	if (!member) error(404, 'Member not found');
	const d = today();
	const [position, capacity, settings, cash, income, loans, arrears, openRequest] = await Promise.all([
		memberPosition(db, id),
		loanCapacity(db, id),
		getSettings(db),
		cashAccounts(db),
		incomeAccounts(db),
		loanBook(db, d, 'ln.member_id = ?', [id]),
		savingsArrears(db, d, id),
		db.prepare("SELECT id, amount, status FROM loan_requests WHERE member_id = ? AND status IN ('pending', 'approved')").bind(id).first<{ id: number; amount: number; status: string }>()
	]);
	const { results: investments } = await db
		.prepare('SELECT * FROM investments WHERE member_id = ? ORDER BY start_date DESC, id DESC')
		.bind(id)
		.all<{ id: number; principal: number; rate_bp: number; tenure_months: number; start_date: string; maturity_date: string; status: string; interest_paid: number; liquidation_preference: string }>();
	const { results: activity } = await db
		.prepare(
			`SELECT e.id, e.entry_date, e.type, e.memo, e.reference, e.reversed_by, e.reverses,
				(SELECT SUM(debit) FROM journal_lines WHERE entry_id = e.id) AS amount
			 FROM journal_entries e WHERE e.member_id = ? ORDER BY e.entry_date DESC, e.id DESC LIMIT 25`
		)
		.bind(id)
		.all<{ id: number; entry_date: string; type: string; memo: string; reference: string; reversed_by: number | null; reverses: number | null; amount: number }>();
	return {
		member,
		position,
		capacity,
		settings: {
			investmentRateBp: settings.investment_rate_bp,
			loanRateBp: settings.loan_rate_bp,
			registrationFee: settings.registration_fee,
			loanLimitPercent: settings.loan_limit_percent,
			requireLoanApproval: settings.require_loan_approval
		},
		arrears: arrears.rows[0] ?? null,
		openRequest,
		cash,
		income,
		investments,
		loans,
		activity,
		today: d,
		canRecord: can(locals.staff, 'officer'),
		mail: locals.staff ? await memberThreads(db, await scopeOf(db, locals.staff), id, member.email) : []
	};
};

/** Fields every money form shares. */
function money(form: Form, memberId: number, staffId: number) {
	return {
		memberId,
		staffId,
		amount: form.money('amount', 'Amount'),
		via: form.required('via', 'Paid via'),
		date: form.date('date'),
		reference: form.str('reference', 120),
		memo: form.str('memo', 300)
	};
}

const target = (r: { entryId: number }, ctx: { params: Record<string, string> }) => `member ${ctx.params.id} · voucher ${r.entryId}`;

export const actions: Actions = {
	savings_deposit: (e) => action(e, 'officer', 'savings.deposit', async ({ db, form, staff, params }) => recorded(db, form, await savingsDeposit(db, money(form, Number(params.id), staff.staffId))), target),
	savings_withdrawal: (e) => action(e, 'officer', 'savings.withdrawal', async ({ db, form, staff, params }) => recorded(db, form, await savingsWithdrawal(db, money(form, Number(params.id), staff.staffId))), target),
	share_purchase: (e) => action(e, 'officer', 'shares.purchase', async ({ db, form, staff, params }) => recorded(db, form, await sharePurchase(db, money(form, Number(params.id), staff.staffId))), target),
	share_redemption: (e) => action(e, 'officer', 'shares.redemption', async ({ db, form, staff, params }) => recorded(db, form, await shareRedemption(db, money(form, Number(params.id), staff.staffId))), target),
	fee: (e) =>
		action(e, 'officer', 'fee.received', async ({ db, form, staff, params }) =>
			recorded(db, form, await feeReceived(db, { ...money(form, Number(params.id), staff.staffId), incomeAccount: form.required('income_account', 'Income account') })), target),
	investment: (e) =>
		action(e, 'officer', 'investment.open', async ({ db, form, staff, params }) =>
			recorded(
				db,
				form,
				await openInvestment(db, {
					...money(form, Number(params.id), staff.staffId),
					tenureMonths: form.int('tenure', 'Tenure'),
					rateBp: form.percentBp('rate', 'Interest rate'),
					liquidationPreference: form.str('preference', 60) || 'At maturity'
				})
			), target),
	loan: (e) =>
		action(e, 'officer', 'loan.disburse', async ({ db, form, staff, params }) => {
			if ((await getSettings(db)).require_loan_approval) throw new InputError('Loans need approval first: record a loan request instead.');
			const tenure = form.int('tenure', 'Tenure');
			return recorded(
				db,
				form,
				await disburseLoan(db, {
					...money(form, Number(params.id), staff.staffId),
					tenureMonths: tenure,
					rateBp: form.percentBp('rate', 'Interest rate'),
					purpose: form.str('purpose', 200)
				})
			);
		}, target),
	loan_request: (e) =>
		action(
			e,
			'officer',
			'loan.request',
			async ({ db, form, staff, params }) => ({
				requestId: await createRequest(db, {
					memberId: Number(params.id),
					amount: form.money('amount', 'Amount'),
					tenureMonths: form.int('tenure', 'Tenure'),
					rateBp: form.percentBp('rate', 'Interest rate'),
					purpose: form.str('purpose', 200),
					staffId: staff.staffId
				})
			}),
			(r, ctx) => `member ${ctx.params.id} · request ${r.requestId}`
		),
	status: (e) =>
		action(e, 'officer', 'member.status', async ({ db, form, params }) => {
			const status = form.str('status');
			if (!['active', 'suspended', 'exited'].includes(status)) throw new InputError('Unknown status.');
			const id = Number(params.id);
			if (status === 'exited') {
				const p = await memberPosition(db, id);
				if (p.savings || p.shares || p.investments || p.loans) {
					throw new InputError('Settle the member’s savings, shares, investments and loans before marking them as exited.');
				}
			}
			await db.prepare('UPDATE members SET status = ? WHERE id = ?').bind(status, id).run();
			return { status };
		}, (r, ctx) => `member ${ctx.params.id} → ${r.status}`)
};

