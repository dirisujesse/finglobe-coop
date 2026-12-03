import { error } from '@sveltejs/kit';
import { getDb, today } from '#lib/server/db/index.ts';
import { entryDetail } from '#lib/server/books/reports.ts';
import { getReceipt } from '#lib/server/backoffice/receipts.ts';
import { reverseEntry } from '#lib/server/books/ops.ts';
import { action } from '#lib/server/backoffice/forms.ts';
import { can } from '#lib/server/auth/guard.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ params, locals }) => {
	const db = await getDb();
	const detail = await entryDetail(db, Number(params.id));
	if (!detail) error(404, 'Voucher not found');
	const receipt = await getReceipt(db, detail.entry.id);
	return { ...detail, receiptTitle: receipt?.title ?? null, today: today(), canReverse: can(locals.staff, 'admin') };
};

export const actions: Actions = {
	reverse: (event) =>
		action(event, 'admin', 'books.reverse', async ({ db, form, staff, params }) => ({
			entryId: await reverseEntry(db, {
				entryId: Number(params.id),
				date: form.date('date'),
				memo: form.required('memo', 'A reason'),
				staffId: staff.staffId
			})
		}), (r, ctx) => `voucher ${ctx.params.id} reversed by #${r.entryId}`)
};
