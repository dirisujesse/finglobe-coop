import { getDb } from '#lib/server/db/index.ts';
import { InputError, action } from '#lib/server/backoffice/forms.ts';
import { requireRole } from '#lib/server/auth/guard.ts';
import { STAFF_DOMAIN, isStaffDomain, normaliseEmail } from '#lib/server/auth/login.ts';
import { destroyAllSessions } from '#lib/server/auth/session.ts';
import type { DB } from '#lib/server/db/index.ts';
import type { Actions, PageServerLoad } from './$types';

const ROLES = ['admin', 'officer', 'viewer'];

export const load: PageServerLoad = async ({ locals }) => {
	requireRole(locals, 'admin');
	const db = await getDb();
	const { results } = await db
		.prepare('SELECT id, email, name, role, active, totp_enabled, created_at, last_login_at FROM staff ORDER BY active DESC, role, email')
		.all<{ id: number; email: string; name: string; role: string; active: number; totp_enabled: number; created_at: string; last_login_at: string | null }>();
	return { staff: results, domain: STAFF_DOMAIN, me: locals.staff!.staffId };
};

/** Refuses changes that would leave nobody able to administer the back office. */
async function keepAnAdmin(db: DB, exceptId: number) {
	const r = await db.prepare("SELECT COUNT(*) AS n FROM staff WHERE role = 'admin' AND active = 1 AND id != ?").bind(exceptId).first<{ n: number }>();
	if (!r || r.n === 0) throw new InputError('There must always be at least one active administrator.');
}

export const actions: Actions = {
	add: (event) =>
		action(event, 'admin', 'staff.add', async ({ db, form }) => {
			const email = normaliseEmail(form.required('email', 'Email', 254));
			if (!isStaffDomain(email)) throw new InputError(`Staff must use an @${STAFF_DOMAIN} address.`);
			const role = form.str('role');
			if (!ROLES.includes(role)) throw new InputError('Choose a role.');
			try {
				await db.prepare('INSERT INTO staff (email, name, role) VALUES (?, ?, ?)').bind(email, form.str('name', 100), role).run();
			} catch {
				throw new InputError(`${email} already has an account.`);
			}
			return { email, role };
		}, (r) => r.email),
	update: (event) =>
		action(event, 'admin', 'staff.update', async ({ db, form, staff }) => {
			const id = form.int('id', 'Staff');
			const role = form.str('role');
			const active = form.bool('active');
			if (!ROLES.includes(role)) throw new InputError('Choose a role.');
			const target = await db.prepare('SELECT role FROM staff WHERE id = ?').bind(id).first<{ role: string }>();
			if (!target) throw new InputError('Staff member not found.');
			if (target.role === 'admin' && (role !== 'admin' || !active)) await keepAnAdmin(db, id);
			if (id === staff.staffId && !active) throw new InputError('You can’t deactivate yourself.');
			await db.prepare('UPDATE staff SET role = ?, active = ?, name = ? WHERE id = ?').bind(role, active ? 1 : 0, form.str('name', 100), id).run();
			if (!active) await destroyAllSessions(db, id);
			return { id, role, active };
		}, (r) => `staff ${r.id}`),
	reset2fa: (event) =>
		action(event, 'admin', 'staff.reset_2fa', async ({ db, form }) => {
			const id = form.int('id', 'Staff');
			await db.prepare('UPDATE staff SET totp_enabled = 0, totp_secret = NULL, totp_last_step = NULL, recovery_codes = NULL WHERE id = ?').bind(id).run();
			await destroyAllSessions(db, id);
			return { id };
		}, (r) => `staff ${r.id}`)
};
