import { getDb, today } from '#lib/server/db/index.ts';
import { loanBook } from '#lib/server/books/reports.ts';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ url }) => {
	const db = await getDb();
	const status = ['active', 'repaid', 'cancelled', 'all', 'arrears'].includes(url.searchParams.get('status') ?? '') ? url.searchParams.get('status')! : 'active';
	const where = status === 'all' ? '1 = 1' : status === 'arrears' ? "ln.status = 'active'" : 'ln.status = ?';
	let loans = await loanBook(db, today(), where, status === 'all' || status === 'arrears' ? [] : [status]);
	if (status === 'arrears') loans = loans.filter((l) => l.arrears > 0);
	return { loans, status };
};
