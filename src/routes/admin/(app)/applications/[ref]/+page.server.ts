import { error, redirect } from '@sveltejs/kit';
import { getDb, today } from '#lib/server/db/index.ts';
import { action } from '#lib/server/backoffice/forms.ts';
import { approveApplication, getApplication, rejectApplication } from '#lib/server/backoffice/applications.ts';
import { can } from '#lib/server/auth/guard.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ params, locals }) => {
	const db = await getDb();
	const app = await getApplication(db, params.ref);
	if (!app) error(404, 'Application not found');
	const member = app.member_id
		? await db.prepare('SELECT id, member_no FROM members WHERE id = ?').bind(app.member_id).first<{ id: number; member_no: string }>()
		: null;
	return { app, member, today: today(), canReview: can(locals.staff, 'officer') };
};

export const actions: Actions = {
	approve: async (event) => {
		const result = await action(event, 'officer', 'application.approve', async ({ db, staff, form, params }) => {
			const m = await approveApplication(db, params.ref!, staff.staffId, form.date('joined_on', 'Joining date'), form.str('note', 500));
			return { memberId: m.id, memberNo: m.memberNo };
		}, (_, { params }) => params.ref!);
		if ('ok' in result && result.ok) redirect(303, `/admin/members/${result.memberId}?welcome=1`);
		return result;
	},
	reject: (event) =>
		action(event, 'officer', 'application.reject', async ({ db, staff, form, params }) => {
			await rejectApplication(db, params.ref!, staff.staffId, form.required('note', 'A reason', 500));
		}, (_, { params }) => params.ref!)
};
