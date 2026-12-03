import { getDb } from '#lib/server/db/index.ts';
import { ACC } from '#lib/server/books/ledger.ts';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ url }) => {
	const db = await getDb();
	const q = (url.searchParams.get('q') ?? '').trim();
	const status = ['active', 'suspended', 'exited', 'all'].includes(url.searchParams.get('status') ?? '') ? url.searchParams.get('status')! : 'active';
	const category = ['Investor', 'Cooperator'].includes(url.searchParams.get('category') ?? '') ? url.searchParams.get('category')! : '';
	const where: string[] = [];
	const params: unknown[] = [];
	if (status !== 'all') {
		where.push('m.status = ?');
		params.push(status);
	}
	if (category) {
		where.push('m.category = ?');
		params.push(category);
	}
	if (q) {
		where.push("(m.first_name || ' ' || m.surname LIKE ? OR m.member_no LIKE ? OR m.email LIKE ? OR m.phone LIKE ?)");
		params.push(...Array(4).fill(`%${q}%`));
	}
	const { results } = await db
		.prepare(
			`SELECT m.id, m.member_no, m.category, m.first_name, m.other_names, m.surname, m.phone, m.email, m.status, m.joined_on,
				COALESCE(SUM(CASE WHEN l.account = '${ACC.SAVINGS}' THEN l.credit - l.debit END), 0) AS savings,
				COALESCE(SUM(CASE WHEN l.account = '${ACC.SHARES}' THEN l.credit - l.debit END), 0) AS shares,
				COALESCE(SUM(CASE WHEN l.account = '${ACC.INVESTMENTS}' THEN l.credit - l.debit END), 0) AS investments,
				COALESCE(SUM(CASE WHEN l.account = '${ACC.LOANS}' THEN l.debit - l.credit END), 0) AS loans
			 FROM members m LEFT JOIN journal_lines l ON l.member_id = m.id
			 ${where.length ? 'WHERE ' + where.join(' AND ') : ''}
			 GROUP BY m.id ORDER BY m.surname, m.first_name LIMIT 500`
		)
		.bind(...params)
		.all<{ id: number; member_no: string; category: string; first_name: string; other_names: string; surname: string; phone: string; email: string; status: string; joined_on: string; savings: number; shares: number; investments: number; loans: number }>();
	return { members: results, q, status, category };
};
