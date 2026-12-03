import { fail } from '@sveltejs/kit';
import { getDb, today } from '#lib/server/db/index.ts';
import { requireRole } from '#lib/server/auth/guard.ts';
import { action, Form, InputError } from '#lib/server/backoffice/forms.ts';
import { cashAccounts } from '#lib/server/backoffice/members.ts';
import { allocate, runDividends, shareholders, surplusFor } from '#lib/server/backoffice/dividends.ts';
import { ACC, BooksError } from '#lib/server/books/ledger.ts';
import { isDate } from '#lib/server/books/dates.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals }) => {
	requireRole(locals, 'admin');
	const db = await getDb();
	const d = today();
	const year = Number(d.slice(0, 4)) - 1;
	const { results: runs } = await db
		.prepare('SELECT r.*, s.email FROM dividend_runs r JOIN staff s ON s.id = r.created_by ORDER BY r.id DESC')
		.all<{ id: number; label: string; as_of: string; paid_on: string; basis: string; rate_bp: number | null; pool: number | null; wht_bp: number; paid_via: string; members: number; gross: number; wht: number; created_at: string; email: string }>();
	return {
		today: d,
		defaults: { label: `${year} financial year`, from: `${year}-01-01`, asOf: `${year}-12-31` },
		surplus: await surplusFor(db, `${year}-01-01`, `${year}-12-31`),
		cash: await cashAccounts(db),
		runs
	};
};

function readTerms(form: Form) {
	const asOf = form.str('as_of', 10);
	if (!isDate(asOf)) throw new InputError('Enter the date shareholdings are taken from.');
	const basis = form.str('basis') === 'pool' ? 'pool' : 'rate';
	return {
		label: form.required('label', 'Name of the run', 80),
		asOf,
		paidOn: form.date('paid_on', 'Payment date'),
		basis: basis as 'rate' | 'pool',
		rateBp: basis === 'rate' ? form.percentBp('rate', 'Dividend rate') : 0,
		pool: basis === 'pool' ? form.money('pool', 'Amount to share out') : 0,
		whtBp: form.str('wht') ? form.percentBp('wht', 'Withholding tax') : 0,
		paidVia: form.required('paid_via', 'Pay to')
	};
}

export const actions: Actions = {
	/** Works out each Cooperator's dividend. Nothing is saved. */
	preview: async ({ locals, request }) => {
		requireRole(locals, 'admin');
		const db = await getDb();
		try {
			const terms = readTerms(new Form(await request.formData()));
			const lines = allocate(await shareholders(db, terms.asOf), terms);
			const yearStart = `${terms.asOf.slice(0, 4)}-01-01`;
			return { action: 'preview', terms, lines, surplus: { from: yearStart, to: terms.asOf, amount: await surplusFor(db, yearStart, terms.asOf) } };
		} catch (err) {
			if (err instanceof InputError || err instanceof BooksError) return fail(400, { action: 'preview', message: err.message });
			throw err;
		}
	},
	/** Posts the dividends: one voucher per member, all together or not at all. */
	run: (event) =>
		action(
			event,
			'admin',
			'dividends.run',
			async ({ db, form, staff }) => {
				const terms = readTerms(form);
				if (terms.paidVia !== ACC.SAVINGS && !terms.paidVia) throw new InputError('Choose how dividends are paid.');
				return runDividends(db, { ...terms, staffId: staff.staffId });
			},
			(r) => `${r.label}: ${r.members} members`
		)
};
