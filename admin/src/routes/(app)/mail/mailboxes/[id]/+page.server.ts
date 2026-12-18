import { error } from '@sveltejs/kit';
import { getDb } from '#lib/server/db/index.ts';
import { requireRole } from '#lib/server/auth/guard.ts';
import { action } from '#lib/server/backoffice/forms.ts';
import type { Mailbox } from '#lib/server/mail/common.ts';
import { mailboxAccess, saveAccess, saveMailbox } from '#lib/server/mail/mailboxes.ts';
import { assignableStaff } from '#lib/server/mail/threads.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, params }) => {
	const staff = requireRole(locals, 'admin');
	const db = await getDb();
	const id = Number(params.id);
	const box = Number.isInteger(id) ? await db.prepare('SELECT * FROM mailboxes WHERE id = ?').bind(id).first<Mailbox>() : null;
	if (!box) error(404, 'Mailbox not found');
	const access = await mailboxAccess(db, id);
	return { box, access, people: await assignableStaff(db), mine: access.some((a) => a.id === staff.staffId && a.member) };
};

const target = (_: unknown, ctx: { params: Record<string, string> }) => `mailbox ${ctx.params.id}`;

export const actions: Actions = {
	save: (e) => action(e, 'admin', 'mail.mailbox.update', async ({ db, form, params }) => ({ id: await saveMailbox(db, Number(params.id), form) }), target),
	access: (e) => action(e, 'admin', 'mail.mailbox.access', async ({ db, form, params }) => saveAccess(db, Number(params.id), form), target)
};
