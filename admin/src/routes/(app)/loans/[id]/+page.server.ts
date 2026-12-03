import { error } from '@sveltejs/kit';
import { getDb, today } from '#lib/server/db/index.ts';
import { loanBook, schedule } from '#lib/server/books/reports.ts';
import { repayLoan } from '#lib/server/books/ops.ts';
import { action } from '#lib/server/backoffice/forms.ts';
import { cashAccounts } from '#lib/server/backoffice/members.ts';
import { can } from '#lib/server/auth/guard.ts';
import { recorded } from '#lib/server/backoffice/receipts.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ params, locals }) => {
	const db = await getDb();
	const d = today();
	const [loan] = await loanBook(db, d, 'ln.id = ?', [Number(params.id)]);
	if (!loan) error(404, 'Loan not found');
	const { results: payments } = await db
		.prepare(
			`SELECT e.id, e.entry_date, e.type, e.reference, e.memo, e.reversed_by,
				SUM(CASE WHEN l.account = '1100' THEN l.credit - l.debit ELSE 0 END) AS principal,
				SUM(CASE WHEN l.account = '4000' THEN l.credit - l.debit ELSE 0 END) AS interest
			 FROM journal_entries e JOIN journal_lines l ON l.entry_id = e.id
			 WHERE l.loan_id = ? GROUP BY e.id ORDER BY e.entry_date, e.id`
		)
		.bind(loan.id)
		.all<{ id: number; entry_date: string; type: string; reference: string; memo: string; reversed_by: number | null; principal: number; interest: number }>();
	let paid = loan.paid;
	const plan = schedule(loan).map((s) => {
		const covered = Math.min(s.amount, Math.max(0, paid));
		paid -= s.amount;
		return { ...s, covered, state: covered >= s.amount ? 'paid' : s.due <= d ? 'overdue' : covered > 0 ? 'part' : 'upcoming' };
	});
	const member = await db.prepare('SELECT email FROM members WHERE id = ?').bind(loan.member_id).first<{ email: string }>();
	return { loan, plan, payments, memberEmail: member?.email ?? '', cash: await cashAccounts(db), today: d, canRecord: can(locals.staff, 'officer') };
};

export const actions: Actions = {
	repay: (event) =>
		action(event, 'officer', 'loan.repayment', async ({ db, form, staff, params }) =>
			recorded(db, form, await repayLoan(db, {
				loanId: Number(params.id),
				amount: form.money('amount', 'Amount'),
				via: form.required('via', 'Received into'),
				date: form.date('date'),
				reference: form.str('reference', 120),
				memo: form.str('memo', 300),
				staffId: staff.staffId
			})
		), (r, ctx) => `loan ${ctx.params.id} · voucher ${r.entryId}`)
};
