import { redirect } from '@sveltejs/kit';
import { getDb } from '#lib/server/db/index.ts';
import { requireRole } from '#lib/server/auth/guard.ts';
import { action } from '#lib/server/backoffice/forms.ts';
import { canSendFrom, scopeOf } from '#lib/server/mail/common.ts';
import { compose, uploads } from '#lib/server/mail/outbound.ts';
import { visibleMailboxes } from '#lib/server/mail/threads.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, url }) => {
	const staff = requireRole(locals, 'officer');
	const db = await getDb();
	const scope = await scopeOf(db, staff);
	const mailboxes = (await visibleMailboxes(db, scope)).filter((m) => m.active && canSendFrom(scope, m.id));
	const memberId = Number(url.searchParams.get('member')) || null;
	const member = memberId
		? await db.prepare('SELECT id, member_no, first_name, surname, email FROM members WHERE id = ?').bind(memberId).first<{ id: number; member_no: string; first_name: string; surname: string; email: string }>()
		: null;
	const to = url.searchParams.get('to') ?? member?.email ?? '';
	// Members' questions belong in Member Success when there is one.
	const preferred = mailboxes.find((m) => member && m.receives && m.address.startsWith('success@')) ?? mailboxes.find((m) => m.receives) ?? mailboxes[0];
	return {
		mailboxes: mailboxes.map((m) => ({ id: m.id, address: m.address, name: m.name, receives: m.receives, send_from: m.send_from, signature: m.signature })),
		selected: Number(url.searchParams.get('box')) || preferred?.id || null,
		to: member ? (member.email ? `${member.first_name} ${member.surname} <${member.email}>` : '') : to,
		member,
		name: staff.name
	};
};

export const actions: Actions = {
	default: async (e) => {
		const r = await action(e, 'officer', 'mail.compose', async (ctx) =>
			compose(ctx.db, await scopeOf(ctx.db, ctx.staff), ctx.staff, {
				mailboxId: Number(ctx.form.str('mailbox', 12)),
				to: ctx.form.str('to', 2000),
				cc: ctx.form.str('cc', 2000),
				subject: ctx.form.str('subject', 300),
				body: ctx.form.str('body', 50_000),
				files: await uploads(ctx.form.files('files')),
				memberId: Number(ctx.form.str('member', 12)) || null
			}),
			(res) => `conversation ${res.threadId}`
		);
		if ('threadId' in r && r.ok) redirect(303, `/mail/${r.threadId}?sent=1`);
		return r;
	}
};
