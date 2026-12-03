import { getDb } from '#lib/server/db/index.ts';
import { requireRole } from '#lib/server/auth/guard.ts';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, url }) => {
	requireRole(locals, 'admin');
	const db = await getDb();
	const q = (url.searchParams.get('q') ?? '').trim();
	const { results } = await db
		.prepare(
			`SELECT a.id, a.at, a.action, a.target, a.details, a.ip, s.email, s.name FROM audit_log a LEFT JOIN staff s ON s.id = a.staff_id
			 ${q ? 'WHERE a.action LIKE ?1 OR a.target LIKE ?1 OR s.email LIKE ?1' : ''} ORDER BY a.id DESC LIMIT 300`
		)
		.bind(...(q ? [`%${q}%`] : []))
		.all<{ id: number; at: string; action: string; target: string; details: string | null; ip: string; email: string | null; name: string | null }>();
	return { rows: results, q };
};
