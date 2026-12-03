import { redirect } from '@sveltejs/kit';
import { getDb, today } from '#lib/server/db/index.ts';
import { cashbook, manualJournal } from '#lib/server/books/ops.ts';
import { InputError, action } from '#lib/server/backoffice/forms.ts';
import { can, requireRole } from '#lib/server/auth/guard.ts';
import { parseNaira } from '#lib/money.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals }) => {
	requireRole(locals, 'officer');
	const db = await getDb();
	const { results: accounts } = await db
		.prepare('SELECT code, name, type, is_cash FROM accounts WHERE active = 1 ORDER BY code')
		.all<{ code: string; name: string; type: string; is_cash: number }>();
	return { accounts, today: today(), canJournal: can(locals.staff, 'admin') };
};

export const actions: Actions = {
	cashbook: async (event) => {
		const result = await action(event, 'officer', 'books.cashbook', async ({ db, form, staff }) => {
			const kind = form.str('kind') === 'income' ? 'income' : 'expense';
			return {
				entryId: await cashbook(db, {
					kind,
					account: form.required('account', 'Account'),
					amount: form.money('amount', 'Amount'),
					via: form.required('via', 'Cash / bank account'),
					date: form.date('date'),
					reference: form.str('reference', 120),
					memo: form.required('memo', 'Description', 300),
					staffId: staff.staffId
				})
			};
		}, (r) => `voucher ${r.entryId}`);
		if ('ok' in result && result.ok) redirect(303, `/admin/books/${result.entryId}`);
		return result;
	},
	journal: async (event) => {
		const result = await action(event, 'admin', 'books.journal', async ({ db, form, staff }) => {
			const accounts = form.all('line_account');
			const debits = form.all('line_debit', 40);
			const credits = form.all('line_credit', 40);
			const lines = accounts
				.map((account, i) => ({ account, debit: debits[i] ? parseNaira(debits[i]) : 0, credit: credits[i] ? parseNaira(credits[i]) : 0 }))
				.filter((l) => l.account && (l.debit || l.credit));
			if (lines.some((l) => l.debit === null || l.credit === null)) throw new InputError('One of the amounts isn’t a valid number.');
			if (lines.length < 2) throw new InputError('A journal needs at least two lines.');
			return {
				entryId: await manualJournal(db, {
					lines: lines as { account: string; debit: number; credit: number }[],
					date: form.date('date'),
					reference: form.str('reference', 120),
					memo: form.required('memo', 'Description', 300),
					staffId: staff.staffId
				})
			};
		}, (r) => `voucher ${r.entryId}`);
		if ('ok' in result && result.ok) redirect(303, `/admin/books/${result.entryId}`);
		return result;
	}
};
