import { error } from '@sveltejs/kit';
import type { Role, StaffSession } from './session.ts';

const RANK: Record<Role, number> = { viewer: 0, officer: 1, admin: 2 };

/** What each role may do. Viewers read; officers also record transactions and review applications; admins manage everything. */
export const can = (staff: StaffSession | null, role: Role) => Boolean(staff && staff.mfaOk && RANK[staff.role] >= RANK[role]);

/** Throws 403 unless the signed-in staff member has at least `role`. Returns the staff session. */
export function requireRole(locals: App.Locals, role: Role): StaffSession {
	const staff = locals.staff;
	if (!staff || !staff.mfaOk) error(401, 'Please sign in.');
	if (RANK[staff.role] < RANK[role]) error(403, `This needs ${role} access.`);
	return staff;
}

/** Only allow internal back-office paths as post-login destinations (no open redirects). */
export const safeNext = (next: string | null) =>
	next && /^\/admin(\/[\w\-./?=&%]*)?$/.test(next) && !next.startsWith('/admin/login') ? next : '/admin';
