import { error } from '@sveltejs/kit';
import { getDb, today } from '#lib/server/db/index.ts';
import { getMember } from '#lib/server/backoffice/members.ts';
import { buildStatement, emailStatement } from '#lib/server/backoffice/statements.ts';
import { action, InputError } from '#lib/server/backoffice/forms.ts';
import { isDate } from '#lib/server/books/dates.ts';
import { can } from '#lib/server/auth/guard.ts';
import type { Actions, PageServerLoad } from './$types';

const period = (url: URL) => {
	const to = isDate(url.searchParams.get('to')) ? url.searchParams.get('to')! : today();
	const from = isDate(url.searchParams.get('from')) ? url.searchParams.get('from')! : `${to.slice(0, 4)}-01-01`;
	return { from, to };
};

export const load: PageServerLoad = async ({ params, url, locals }) => {
	const db = await getDb();
	const member = await getMember(db, Number(params.id));
	if (!member) error(404, 'Member not found');
	const { from, to } = period(url);
	return { member, from, to, ...(await buildStatement(db, member.id, from, to)), printedAt: today(), canEmail: can(locals.staff, 'officer') };
};

export const actions: Actions = {
	email: (event) =>
		action(
			event,
			'officer',
			'statement.email',
			async ({ db, params, form }) => {
				const from = form.str('from', 10);
				const to = form.str('to', 10);
				if (!isDate(from) || !isDate(to) || from > to) throw new InputError('Choose a valid period.');
				try {
					return { emailedTo: await emailStatement(db, Number(params.id), from, to), from, to };
				} catch (err) {
					console.error('[statement] email failed', err);
					throw new InputError(err instanceof Error && err.message === 'No email address on file' ? 'This member has no email address on file. Add one on their profile first.' : 'The statement could not be emailed. Please try again.');
				}
			},
			(r, ctx) => `member ${ctx.params.id} · ${r.from} to ${r.to}`
		)
};
