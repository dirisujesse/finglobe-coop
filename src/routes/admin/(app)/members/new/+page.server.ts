import { redirect } from '@sveltejs/kit';
import { today } from '#lib/server/db/index.ts';
import { action } from '#lib/server/backoffice/forms.ts';
import { createMember } from '#lib/server/backoffice/applications.ts';
import { memberFormOptions, readMemberForm } from '#lib/server/backoffice/members.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async () => ({ today: today(), ...memberFormOptions });

export const actions: Actions = {
	default: async (event) => {
		const result = await action(event, 'officer', 'member.create', async ({ db, form }) => {
			const m = await createMember(db, readMemberForm(form));
			return { memberId: m.id, memberNo: m.memberNo };
		}, (r) => r.memberNo);
		if ('ok' in result && result.ok) redirect(303, `/admin/members/${result.memberId}`);
		return result;
	}
};
