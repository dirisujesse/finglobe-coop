import { redirect } from '@sveltejs/kit';
import { getDb } from '#lib/server/db/index.ts';
import { destroySession } from '#lib/server/auth/session.ts';
import { audit } from '#lib/server/auth/audit.ts';
import type { RequestHandler } from './$types';

export const POST: RequestHandler = async (event) => {
	const db = await getDb();
	if (event.locals.staff) await audit(db, event, 'logout', event.locals.staff.email);
	await destroySession(db, event.cookies);
	redirect(303, '/admin/login');
};
