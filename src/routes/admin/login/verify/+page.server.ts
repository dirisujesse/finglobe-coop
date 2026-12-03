import { fail, redirect } from '@sveltejs/kit';
import { getDb } from '#lib/server/db/index.ts';
import { safeNext } from '#lib/server/auth/guard.ts';
import { CODE_MINUTES, LOGIN_COOKIE, checkCode, findStaff, issueCode, rateLimited } from '#lib/server/auth/login.ts';
import { createSession } from '#lib/server/auth/session.ts';
import { audit } from '#lib/server/auth/audit.ts';
import { sendMail, signInCode } from '#lib/server/email.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ cookies, url }) => {
	const email = cookies.get(LOGIN_COOKIE);
	if (!email) redirect(303, '/admin/login' + url.search);
	return { email, minutes: CODE_MINUTES };
};

const ip = (event: { getClientAddress: () => string }) => {
	try {
		return event.getClientAddress();
	} catch {
		return '';
	}
};

export const actions: Actions = {
	verify: async (event) => {
		const { request, cookies, url } = event;
		const email = cookies.get(LOGIN_COOKIE);
		if (!email) redirect(303, '/admin/login');
		const code = String((await request.formData()).get('code') ?? '').replace(/\D/g, '');
		const db = await getDb();
		const result = await checkCode(db, email, code);
		if (result !== 'ok') {
			await audit(db, event, 'login.code_failed', email);
			return fail(400, {
				message: result === 'expired' ? 'That code has expired or been used too many times. Request a new one.' : 'That code isn’t right. Check the latest email and try again.'
			});
		}
		const staff = await findStaff(db, email);
		if (!staff) return fail(403, { message: 'This account no longer has back-office access.' });

		await createSession(db, cookies, {
			staffId: staff.id,
			mfaOk: !staff.totp_enabled,
			ip: ip(event),
			userAgent: request.headers.get('user-agent') ?? '',
			secure: url.protocol === 'https:'
		});
		cookies.delete(LOGIN_COOKIE, { path: '/admin/login' });
		const next = url.searchParams.get('next');
		if (staff.totp_enabled) {
			redirect(303, `/admin/login/2fa${next ? `?next=${encodeURIComponent(next)}` : ''}`);
		}
		await db.prepare('UPDATE staff SET last_login_at = ? WHERE id = ?').bind(new Date().toISOString(), staff.id).run();
		await audit(db, event, 'login.success', email, { mfa: false }, staff.id);
		redirect(303, safeNext(next));
	},

	resend: async (event) => {
		const { cookies } = event;
		const email = cookies.get(LOGIN_COOKIE);
		if (!email) redirect(303, '/admin/login');
		const db = await getDb();
		const limited = await rateLimited(db, email, ip(event));
		if (limited) return fail(429, { message: limited });
		const staff = await findStaff(db, email);
		if (staff) {
			const code = await issueCode(db, email, ip(event));
			await sendMail({ to: email, ...signInCode(code, CODE_MINUTES) }).catch((err) => console.error('[login] resend failed', err));
		}
		return { resent: true };
	}
};
