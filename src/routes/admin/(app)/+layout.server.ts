import { getDb } from '#lib/server/db/index.ts';
import { requireRole } from '#lib/server/auth/guard.ts';
import type { LayoutServerLoad } from './$types';

export const load: LayoutServerLoad = async ({ locals }) => {
	const staff = requireRole(locals, 'viewer');
	const db = await getDb();
	const r = await db.prepare("SELECT COUNT(*) AS n FROM applications WHERE status = 'pending'").first<{ n: number }>();
	return {
		staff: { email: staff.email, name: staff.name, role: staff.role, totpEnabled: staff.totpEnabled },
		pending: r?.n ?? 0
	};
};
