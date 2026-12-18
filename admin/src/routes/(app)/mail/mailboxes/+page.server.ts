import { redirect } from '@sveltejs/kit';
import { getDb } from '#lib/server/db/index.ts';
import { requireRole } from '#lib/server/auth/guard.ts';
import { action } from '#lib/server/backoffice/forms.ts';
import { mailboxesWithStats, saveMailbox } from '#lib/server/mail/mailboxes.ts';
import { assignableStaff } from '#lib/server/mail/threads.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals }) => {
	requireRole(locals, 'admin');
	const db = await getDb();
	return { mailboxes: await mailboxesWithStats(db), people: await assignableStaff(db) };
};

export const actions: Actions = {
	create: async (e) => {
		const r = await action(e, 'admin', 'mail.mailbox.create', async ({ db, form }) => ({ id: await saveMailbox(db, null, form) }), (res) => `mailbox ${res.id}`);
		if ('id' in r && r.ok) redirect(303, `/mail/mailboxes/${r.id}?created=1`);
		return r;
	}
};
