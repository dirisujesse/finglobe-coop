import { getDb, today } from '#lib/server/db/index.ts';
import { journal } from '#lib/server/books/reports.ts';
import { isDate } from '#lib/server/books/dates.ts';
import { ENTRY_LABELS } from '#lib/backoffice.ts';
import type { PageServerLoad } from './$types';

const PAGE = 100;

export const load: PageServerLoad = async ({ url }) => {
	const db = await getDb();
	const to = isDate(url.searchParams.get('to')) ? url.searchParams.get('to')! : today();
	const from = isDate(url.searchParams.get('from')) ? url.searchParams.get('from')! : `${to.slice(0, 7)}-01`;
	const type = url.searchParams.get('type') ?? '';
	const page = Math.max(1, Number(url.searchParams.get('page')) || 1);
	const rows = await journal(db, { from, to, type: ENTRY_LABELS[type] ? type : undefined, limit: PAGE + 1, offset: (page - 1) * PAGE });
	return { rows: rows.slice(0, PAGE), more: rows.length > PAGE, from, to, type, page, types: ENTRY_LABELS };
};
