import { getDb } from '#lib/server/db/index.ts';
import { can, requireRole } from '#lib/server/auth/guard.ts';
import { scopeOf, STATUSES, type Status } from '#lib/server/mail/common.ts';
import { assignableStaff, listThreads, statusCounts, visibleMailboxes } from '#lib/server/mail/threads.ts';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, url }) => {
	const staff = requireRole(locals, 'viewer');
	const db = await getDb();
	const scope = await scopeOf(db, staff);
	const sp = url.searchParams;
	const s = sp.get('status') ?? 'open';
	const status = (s === 'all' || (STATUSES as readonly string[]).includes(s) ? s : 'open') as Status | 'all';
	const mailboxes = await visibleMailboxes(db, scope);
	const box = Number(sp.get('box')) || null;
	const filter = {
		mailbox: box && (scope.all || scope.boxes.includes(box)) ? box : null,
		assignee: sp.get('who') ?? '',
		q: (sp.get('q') ?? '').trim().slice(0, 100)
	};
	const page = Math.max(1, Number(sp.get('page')) || 1);
	const [list, counts, people] = await Promise.all([
		listThreads(db, scope, { ...filter, status, page }),
		statusCounts(db, scope, filter),
		assignableStaff(db)
	]);
	return {
		...list,
		counts,
		status,
		filter,
		page,
		mailboxes: mailboxes.map((m) => ({ id: m.id, address: m.address, name: m.name, receives: m.receives, active: m.active })),
		people,
		me: staff.staffId,
		canCompose: can(staff, 'officer') && (scope.all || scope.boxes.length > 0),
		isAdmin: scope.all,
		hasAccess: scope.all || scope.boxes.length > 0
	};
};
