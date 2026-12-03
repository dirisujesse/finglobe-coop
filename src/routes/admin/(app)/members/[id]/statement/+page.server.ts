import { error } from '@sveltejs/kit';
import { getDb, today } from '#lib/server/db/index.ts';
import { getMember } from '#lib/server/backoffice/members.ts';
import { memberStatement } from '#lib/server/books/reports.ts';
import { isDate } from '#lib/server/books/dates.ts';
import { ACC } from '#lib/server/books/ledger.ts';
import type { PageServerLoad } from './$types';

/** Products shown on a statement, with the side that increases the member's balance. */
const PRODUCTS = [
	{ account: ACC.SAVINGS, title: 'Savings', increase: 'credit' },
	{ account: ACC.SHARES, title: 'Shares', increase: 'credit' },
	{ account: ACC.INVESTMENTS, title: 'Investments', increase: 'credit' },
	{ account: ACC.LOANS, title: 'Loans (principal owed)', increase: 'debit' }
] as const;

export const load: PageServerLoad = async ({ params, url }) => {
	const db = await getDb();
	const member = await getMember(db, Number(params.id));
	if (!member) error(404, 'Member not found');
	const to = isDate(url.searchParams.get('to')) ? url.searchParams.get('to')! : today();
	const from = isDate(url.searchParams.get('from')) ? url.searchParams.get('from')! : `${to.slice(0, 4)}-01-01`;

	const all = await memberStatement(db, member.id, '0000-01-01', to);
	const sections = PRODUCTS.map((p) => {
		const sign = (l: { debit: number; credit: number }) => (p.increase === 'credit' ? l.credit - l.debit : l.debit - l.credit);
		const lines = all.filter((l) => l.account === p.account);
		const opening = lines.filter((l) => l.entry_date < from).reduce((s, l) => s + sign(l), 0);
		let running = opening;
		const rows = lines
			.filter((l) => l.entry_date >= from)
			.map((l) => {
				running += sign(l);
				return { ...l, change: sign(l), balance: running };
			});
		return { ...p, opening, rows, closing: running };
	}).filter((s) => s.opening || s.rows.length);

	// Income lines: fees and loan interest the member paid in the period.
	const charges = all.filter((l) => l.entry_date >= from && !PRODUCTS.some((p) => p.account === l.account) && l.credit - l.debit !== 0);
	return { member, from, to, sections, charges, printedAt: today() };
};
