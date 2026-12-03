import { getDb } from '#lib/server/db/index.ts';
import { requireRole } from '#lib/server/auth/guard.ts';
import { listRequests, requestCounts } from '#lib/server/backoffice/loanRequests.ts';
import type { PageServerLoad } from './$types';

const VIEWS = {
	pending: ['pending'],
	approved: ['approved'],
	closed: ['disbursed', 'rejected', 'cancelled']
} as const;

export const load: PageServerLoad = async ({ locals, url }) => {
	requireRole(locals, 'viewer');
	const db = await getDb();
	const view = (url.searchParams.get('view') ?? 'pending') as keyof typeof VIEWS;
	const v = view in VIEWS ? view : 'pending';
	return { view: v, requests: await listRequests(db, [...VIEWS[v]]), counts: await requestCounts(db) };
};
