import { getDb, today } from '#lib/server/db/index.ts';
import { requireRole } from '#lib/server/auth/guard.ts';
import { isDate } from '#lib/server/books/dates.ts';
import { audit } from '#lib/server/auth/audit.ts';
import { nairaPlain, ENTRY_LABELS } from '#lib/backoffice.ts';
import type { RequestHandler } from './$types';

const csv = (v: unknown) => {
	const s = String(v ?? '');
	// Quote, and neutralise spreadsheet formulas.
	return `"${(/^[=+\-@]/.test(s) ? "'" + s : s).replace(/"/g, '""')}"`;
};

/** One row per journal line, for import into a spreadsheet or accounting package. */
export const GET: RequestHandler = async (event) => {
	requireRole(event.locals, 'viewer');
	const { url } = event;
	const db = await getDb();
	const to = isDate(url.searchParams.get('to')) ? url.searchParams.get('to')! : today();
	const from = isDate(url.searchParams.get('from')) ? url.searchParams.get('from')! : '0000-01-01';
	const type = url.searchParams.get('type');
	const { results } = await db
		.prepare(
			`SELECT e.id, e.entry_date, e.type, e.memo, e.reference, e.reverses, e.reversed_by, m.member_no,
				CASE WHEN m.id IS NULL THEN '' ELSE m.first_name || ' ' || m.surname END AS member_name,
				l.account, a.name AS account_name, l.debit, l.credit, l.loan_id, l.investment_id, s.email AS created_by
			 FROM journal_lines l JOIN journal_entries e ON e.id = l.entry_id JOIN accounts a ON a.code = l.account
			 JOIN staff s ON s.id = e.created_by LEFT JOIN members m ON m.id = COALESCE(l.member_id, e.member_id)
			 WHERE e.entry_date BETWEEN ? AND ? ${type && ENTRY_LABELS[type] ? 'AND e.type = ?' : ''}
			 ORDER BY e.entry_date, e.id, l.id`
		)
		.bind(from, to, ...(type && ENTRY_LABELS[type] ? [type] : []))
		.all<Record<string, string | number | null>>();
	const header = ['Voucher', 'Date', 'Type', 'Account code', 'Account', 'Debit', 'Credit', 'Member no', 'Member', 'Loan', 'Investment', 'Memo', 'Reference', 'Reverses', 'Reversed by', 'Recorded by'];
	const lines = results.map((r) =>
		[r.id, r.entry_date, ENTRY_LABELS[r.type as string] ?? r.type, r.account, r.account_name, nairaPlain(Number(r.debit)), nairaPlain(Number(r.credit)), r.member_no, r.member_name, r.loan_id, r.investment_id, r.memo, r.reference, r.reverses, r.reversed_by, r.created_by]
			.map(csv)
			.join(',')
	);
	await audit(db, event, 'books.export', `${from}..${to}`);
	return new Response([header.map(csv).join(','), ...lines].join('\r\n') + '\r\n', {
		headers: {
			'content-type': 'text/csv; charset=utf-8',
			'content-disposition': `attachment; filename="finglobe-journal-${from === '0000-01-01' ? 'all' : from}-to-${to}.csv"`
		}
	});
};
