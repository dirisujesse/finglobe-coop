import { getDb } from '#lib/server/db/index.ts';
import { requireRole } from '#lib/server/auth/guard.ts';
import { scopeOf } from '#lib/server/mail/common.ts';
import { needsAttention } from '#lib/server/mail/threads.ts';
import type { LayoutServerLoad } from './$types';

export const load: LayoutServerLoad = async ({ locals }) => {
	const staff = requireRole(locals, 'viewer');
	const db = await getDb();
	const r = await db
		.prepare(
			`SELECT (SELECT COUNT(*) FROM applications WHERE status = 'pending') AS n,
				(SELECT COUNT(*) FROM loan_requests WHERE status = ?) AS loans`
		)
		.bind(staff.role === 'admin' ? 'pending' : 'approved')
		.first<{ n: number; loans: number }>();
	const scope = await scopeOf(db, staff);
	return {
		staff: { email: staff.email, name: staff.name, role: staff.role, totpEnabled: staff.totpEnabled },
		pending: r?.n ?? 0,
		/** Requests waiting on this person: approval for administrators, payout for officers. */
		loanRequests: r?.loans ?? 0,
		/** Open conversations that are unassigned (in my mailboxes) or assigned to me. */
		mail: await needsAttention(db, scope),
		/** Whether this person has any mailbox (administrators always do). */
		hasMail: scope.all || scope.boxes.length > 0
	};
};
