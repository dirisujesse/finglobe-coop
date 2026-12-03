import { getDb, today } from '#lib/server/db/index.ts';
import { termInterest } from '#lib/server/books/ops.ts';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ url }) => {
	const db = await getDb();
	const d = today();
	const status = ['active', 'matured', 'liquidated', 'rolled_over', 'cancelled', 'all'].includes(url.searchParams.get('status') ?? '') ? url.searchParams.get('status')! : 'active';
	const where = status === 'all' ? '1 = 1' : status === 'matured' ? "i.status = 'active' AND i.maturity_date <= ?" : 'i.status = ?';
	const params = status === 'all' ? [] : status === 'matured' ? [d] : [status];
	const { results } = await db
		.prepare(
			`SELECT i.*, m.member_no, m.first_name, m.surname FROM investments i JOIN members m ON m.id = i.member_id
			 WHERE ${where} ORDER BY i.maturity_date, i.id LIMIT 500`
		)
		.bind(...params)
		.all<{ id: number; member_id: number; member_no: string; first_name: string; surname: string; principal: number; rate_bp: number; tenure_months: number; start_date: string; maturity_date: string; status: string; interest_paid: number }>();
	return { investments: results.map((i) => ({ ...i, interest: termInterest(i.principal, i.rate_bp, i.tenure_months) })), status, today: d };
};
