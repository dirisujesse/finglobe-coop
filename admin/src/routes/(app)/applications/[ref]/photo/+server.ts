import { error } from '@sveltejs/kit';
import { getDb } from '#lib/server/db/index.ts';
import { requireRole } from '#lib/server/auth/guard.ts';
import { downloadFile } from '@finglobe/shared/server/firebase.ts';
import type { RequestHandler } from './$types';

/** Streams an applicant's passport photo from Firebase Storage to signed-in staff only. */
export const GET: RequestHandler = async ({ params, locals }) => {
	requireRole(locals, 'viewer');
	const db = await getDb();
	const row = await db.prepare('SELECT photo_path FROM applications WHERE ref = ?').bind(params.ref).first<{ photo_path: string | null }>();
	if (!row?.photo_path) error(404, 'No photo');
	const res = await downloadFile(row.photo_path).catch(() => null);
	if (!res?.ok || !res.body) error(502, 'Could not load the photo');
	return new Response(res.body, {
		headers: { 'content-type': res.headers.get('content-type') ?? 'image/jpeg', 'cache-control': 'private, max-age=300' }
	});
};
