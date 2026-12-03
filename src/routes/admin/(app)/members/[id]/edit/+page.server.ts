import { error, redirect } from '@sveltejs/kit';
import { getDb, today } from '#lib/server/db/index.ts';
import { InputError, action } from '#lib/server/backoffice/forms.ts';
import { getMember, memberFormOptions, readMemberForm, updateMember } from '#lib/server/backoffice/members.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ params }) => {
	const member = await getMember(await getDb(), Number(params.id));
	if (!member) error(404, 'Member not found');
	return { member, today: today(), ...memberFormOptions };
};

export const actions: Actions = {
	default: async (event) => {
		const id = Number(event.params.id);
		const result = await action(event, 'officer', 'member.update', async ({ db, form }) => {
			const before = await getMember(db, id);
			if (!before) throw new InputError('Member not found.');
			const m = readMemberForm(form);
			const entries = await db.prepare('SELECT COUNT(*) AS n FROM journal_lines WHERE member_id = ? AND account = ?').bind(id, '3000').first<{ n: number }>();
			if (before.category === 'Cooperator' && m.category === 'Investor' && entries && entries.n > 0) {
				throw new InputError('This member holds shares; redeem them before changing to Investor.');
			}
			await updateMember(db, id, m);
		}, () => String(id));
		if ('ok' in result && result.ok) redirect(303, `/admin/members/${id}`);
		return result;
	}
};
