import { error } from '@sveltejs/kit';
import { getDb } from '#lib/server/db/index.ts';
import { action, InputError } from '#lib/server/backoffice/forms.ts';
import { emailReceipt, getReceipt } from '#lib/server/backoffice/receipts.ts';
import { can } from '#lib/server/auth/guard.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ params, locals }) => {
	const receipt = await getReceipt(await getDb(), Number(params.id));
	if (!receipt) error(404, 'There is no receipt for this voucher: it isn’t money received from or paid to a member.');
	return { receipt, canEmail: can(locals.staff, 'officer') };
};

export const actions: Actions = {
	email: (event) =>
		action(
			event,
			'officer',
			'receipt.email',
			async ({ db, params }) => {
				const r = await emailReceipt(db, Number(params.id));
				if ('emailError' in r) throw new InputError(r.emailError);
				return r as { emailedTo: string };
			},
			(r, ctx) => `voucher ${ctx.params.id} → ${r.emailedTo}`
		)
};
