import { error } from '@sveltejs/kit';
import { getDb } from '#lib/server/db/index.ts';
import { requireRole } from '#lib/server/auth/guard.ts';
import { action } from '#lib/server/backoffice/forms.ts';
import { canWork, formatAddr, scopeOf } from '#lib/server/mail/common.ts';
import { reply, uploads } from '#lib/server/mail/outbound.ts';
import { addNote, assign, assignableStaff, getThread, linkMember, markRead, markSpam, setStatus, unblock } from '#lib/server/mail/threads.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, params }) => {
	const staff = requireRole(locals, 'viewer');
	const db = await getDb();
	const scope = await scopeOf(db, staff);
	const data = /^\d+$/.test(params.id) ? await getThread(db, scope, Number(params.id)) : null;
	if (!data) error(404, 'Conversation not found');
	if (data.thread.unread) await markRead(db, data.thread.id);
	const mailbox = await db.prepare('SELECT address, send_from, receives FROM mailboxes WHERE id = ?').bind(data.thread.mailbox_id).first<{ address: string; send_from: string; receives: number }>();
	// Reply-all: the other people on the last email they sent, less ourselves and the contact.
	const own = new Set([mailbox?.address, mailbox?.send_from, data.thread.contact_email].map((s) => s?.toLowerCase()));
	const lastIn = [...data.messages].reverse().find((m) => m.direction === 'in');
	const cc = lastIn ? [...lastIn.to, ...lastIn.cc].filter((a) => !own.has(a.address.toLowerCase())) : [];
	return {
		...data,
		thread: { ...data.thread, unread: 0 },
		cc: [...new Map(cc.map((a) => [a.address, a])).values()].map(formatAddr).join(', '),
		people: await assignableStaff(db),
		me: staff.staffId,
		canWork: canWork(scope, data.thread),
		sendFrom: mailbox?.send_from ?? ''
	};
};

const id = (params: Record<string, string>) => Number(params.id);
const target = (_: unknown, ctx: { params: Record<string, string> }) => `conversation ${ctx.params.id}`;
const scoped = async (ctx: { db: Parameters<typeof scopeOf>[0]; staff: Parameters<typeof scopeOf>[1] }) => scopeOf(ctx.db, ctx.staff);

export const actions: Actions = {
	reply: (e) =>
		action(e, 'officer', 'mail.reply', async (ctx) => {
			const r = await reply(ctx.db, await scoped(ctx), ctx.staff, id(ctx.params), {
				body: ctx.form.str('body', 50_000),
				cc: ctx.form.str('cc', 2000),
				files: await uploads(ctx.form.files('files')),
				close: ctx.form.str('then', 10) === 'close'
			});
			return { to: r.to, closed: ctx.form.str('then', 10) === 'close' };
		}, target),
	note: (e) =>
		action(e, 'officer', 'mail.note', async (ctx) => addNote(ctx.db, await scoped(ctx), ctx.staff, id(ctx.params), ctx.form.str('note', 5000)), target),
	assign: (e) =>
		action(
			e,
			'officer',
			'mail.assign',
			async (ctx) => {
				const v = ctx.form.str('assignee', 12);
				return assign(ctx.db, await scoped(ctx), ctx.staff, id(ctx.params), v === 'me' ? ctx.staff.staffId : Number(v) || null);
			},
			target
		),
	status: (e) =>
		action(e, 'officer', 'mail.status', async (ctx) => setStatus(ctx.db, await scoped(ctx), id(ctx.params), ctx.form.str('status', 10)), target),
	spam: (e) =>
		action(e, 'officer', 'mail.spam', async (ctx) => markSpam(ctx.db, await scoped(ctx), ctx.staff, id(ctx.params), ctx.form.bool('block')), target),
	unblock: (e) => action(e, 'officer', 'mail.unblock', async (ctx) => unblock(ctx.db, await scoped(ctx), id(ctx.params)), target),
	member: (e) =>
		action(e, 'officer', 'mail.member', async (ctx) => linkMember(ctx.db, await scoped(ctx), id(ctx.params), ctx.form.str('member_no', 30)), target)
};
