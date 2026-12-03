import { fail, redirect } from '@sveltejs/kit';
import { getDb } from '#lib/server/db/index.ts';
import { safeNext } from '#lib/server/auth/guard.ts';
import { completeMfa, destroySession } from '#lib/server/auth/session.ts';
import { checkSecondFactor } from '#lib/server/auth/twofactor.ts';
import { audit } from '#lib/server/auth/audit.ts';
import type { StaffRow } from '#lib/server/auth/login.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, url }) => {
	if (!locals.staff) redirect(303, '/admin/login');
	if (locals.staff.mfaOk) redirect(303, safeNext(url.searchParams.get('next')));
	return { email: locals.staff.email };
};

export const actions: Actions = {
	verify: async (event) => {
		const { locals, request, url } = event;
		const s = locals.staff;
		if (!s) redirect(303, '/admin/login');
		const db = await getDb();
		const staff = await db.prepare('SELECT * FROM staff WHERE id = ?').bind(s.staffId).first<StaffRow>();
		if (!staff) redirect(303, '/admin/login');
		const code = String((await request.formData()).get('code') ?? '');
		const kind = await checkSecondFactor(db, staff, code);
		if (!kind) {
			await audit(db, event, 'login.2fa_failed', staff.email);
			return fail(400, { message: 'That code isn’t right. Use the current code from your authenticator app, or a recovery code.' });
		}
		await completeMfa(db, s.sessionId);
		await db.prepare('UPDATE staff SET last_login_at = ? WHERE id = ?').bind(new Date().toISOString(), staff.id).run();
		await audit(db, event, 'login.success', staff.email, { mfa: kind });
		redirect(303, safeNext(url.searchParams.get('next')));
	},
	cancel: async ({ cookies }) => {
		await destroySession(await getDb(), cookies);
		redirect(303, '/admin/login');
	}
};
