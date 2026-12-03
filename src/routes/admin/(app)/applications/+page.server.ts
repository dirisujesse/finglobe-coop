import { getDb } from '#lib/server/db/index.ts';
import { action } from '#lib/server/backoffice/forms.ts';
import { importFromFirestore } from '#lib/server/backoffice/applications.ts';
import { InputError } from '#lib/server/backoffice/forms.ts';
import type { Actions, PageServerLoad } from './$types';

const STATUSES = ['pending', 'approved', 'rejected', 'all'] as const;

export const load: PageServerLoad = async ({ url }) => {
	const db = await getDb();
	const status = (STATUSES as readonly string[]).includes(url.searchParams.get('status') ?? '') ? url.searchParams.get('status')! : 'pending';
	const q = (url.searchParams.get('q') ?? '').trim();
	const where: string[] = [];
	const params: unknown[] = [];
	if (status !== 'all') {
		where.push('status = ?');
		params.push(status);
	}
	if (q) {
		where.push('(full_name LIKE ? OR ref LIKE ? OR email LIKE ? OR phone LIKE ?)');
		params.push(...Array(4).fill(`%${q}%`));
	}
	const { results } = await db
		.prepare(`SELECT ref, created_at, status, category, full_name, email, phone FROM applications ${where.length ? 'WHERE ' + where.join(' AND ') : ''} ORDER BY created_at DESC LIMIT 200`)
		.bind(...params)
		.all<{ ref: string; created_at: string; status: string; category: string; full_name: string; email: string; phone: string }>();
	const counts = await db
		.prepare("SELECT SUM(status = 'pending') AS pending, SUM(status = 'approved') AS approved, SUM(status = 'rejected') AS rejected, COUNT(*) AS total FROM applications")
		.first<{ pending: number; approved: number; rejected: number; total: number }>();
	return { applications: results, status, q, counts };
};

export const actions: Actions = {
	import: (event) =>
		action(event, 'admin', 'applications.import', async ({ db }) => {
			try {
				return await importFromFirestore(db);
			} catch (err) {
				throw new InputError(`Import failed: ${err instanceof Error ? err.message.split('\n')[0] : err}`);
			}
		})
};
