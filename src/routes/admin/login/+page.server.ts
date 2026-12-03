import { fail, redirect } from '@sveltejs/kit';
import { getDb } from '#lib/server/db/index.ts';
import { safeNext } from '#lib/server/auth/guard.ts';
import { CODE_MINUTES, LOGIN_COOKIE, STAFF_DOMAIN, findStaff, isStaffDomain, issueCode, normaliseEmail, rateLimited } from '#lib/server/auth/login.ts';
import { sendMail, signInCode } from '#lib/server/email.ts';
import { audit } from '#lib/server/auth/audit.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, url }) => {
	if (locals.staff?.mfaOk) redirect(303, safeNext(url.searchParams.get('next')));
	return { domain: STAFF_DOMAIN };
};

export const actions: Actions = {
	default: async (event) => {
		const { request, cookies, url } = event;
		const email = normaliseEmail(String((await request.formData()).get('email') ?? ''));
		if (!isStaffDomain(email)) {
			return fail(400, { email, message: `Use your @${STAFF_DOMAIN} email address.` });
		}
		const db = await getDb();
		let ip = '';
		try {
			ip = event.getClientAddress();
		} catch {
			/* dev */
		}
		const limited = await rateLimited(db, email, ip);
		if (limited) return fail(429, { email, message: limited });

		const staff = await findStaff(db, email);
		if (staff) {
			const code = await issueCode(db, email, ip);
			try {
				await sendMail({ to: email, ...signInCode(code, CODE_MINUTES) });
			} catch (err) {
				console.error('[login] could not send code', err);
				return fail(502, { email, message: 'We couldn’t send the code just now. Please try again in a minute.' });
			}
			await audit(db, event, 'login.code_sent', email, undefined, staff.id);
		} else {
			// Same response as for staff, so the form can't be used to discover who has access.
			await audit(db, event, 'login.unknown_email', email);
		}
		cookies.set(LOGIN_COOKIE, email, { path: '/admin/login', httpOnly: true, sameSite: 'lax', secure: url.protocol === 'https:', maxAge: CODE_MINUTES * 60 });
		const next = url.searchParams.get('next');
		redirect(303, `/admin/login/verify${next ? `?next=${encodeURIComponent(next)}` : ''}`);
	}
};
