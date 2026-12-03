/**
 * The AGM dividend (profit share) run for Cooperators, in proportion to the shares each held on a
 * chosen date. Either a rate on shares (e.g. 8%) or a fixed sum shared out. Optional withholding
 * tax is held back for remittance. Each member gets their own voucher; the whole run is one
 * atomic batch, and a financial year can only be paid once.
 */
import type { D1PreparedStatement } from '@cloudflare/workers-types/index.ts';
import type { DB } from '../db/index.ts';
import { ACC, BooksError, checkAccount, entryStatements } from '../books/ledger.ts';
import { accountTotals, normalBalance } from '../books/reports.ts';

export const DIVIDENDS = '3300';
export const WHT = '2200';

export interface DividendLine {
	memberId: number;
	member_no: string;
	name: string;
	email: string;
	shares: number;
	gross: number;
	wht: number;
	net: number;
}

/** Active Cooperators and the shares each held at the end of `asOf`. */
export async function shareholders(db: DB, asOf: string) {
	const { results } = await db
		.prepare(
			`SELECT m.id, m.member_no, m.first_name, m.surname, m.email, SUM(l.credit - l.debit) AS shares
			 FROM journal_lines l JOIN journal_entries e ON e.id = l.entry_id JOIN members m ON m.id = l.member_id
			 WHERE l.account = ? AND e.entry_date <= ? AND m.status = 'active' AND m.category = 'Cooperator'
			 GROUP BY m.id HAVING shares > 0 ORDER BY m.surname, m.first_name`
		)
		.bind(ACC.SHARES, asOf)
		.all<{ id: number; member_no: string; first_name: string; surname: string; email: string; shares: number }>();
	return results;
}

export function allocate(
	holders: Awaited<ReturnType<typeof shareholders>>,
	o: { basis: 'rate' | 'pool'; rateBp: number; pool: number; whtBp: number }
): DividendLine[] {
	const totalShares = holders.reduce((s, h) => s + h.shares, 0);
	let gross: number[];
	if (o.basis === 'rate') {
		gross = holders.map((h) => Math.round((h.shares * o.rateBp) / 10000));
	} else {
		// Largest-remainder method: shares out exactly the pool, to the kobo.
		const exact = holders.map((h) => (totalShares ? (o.pool * h.shares) / totalShares : 0));
		gross = exact.map(Math.floor);
		let left = o.pool - gross.reduce((s, g) => s + g, 0);
		const order = exact.map((x, i) => [x - Math.floor(x), i] as const).sort((a, b) => b[0] - a[0]);
		for (let k = 0; left > 0 && k < order.length; k++, left--) gross[order[k][1]]++;
	}
	return holders
		.map((h, i) => {
			const wht = Math.round((gross[i] * o.whtBp) / 10000);
			return { memberId: h.id, member_no: h.member_no, name: `${h.first_name} ${h.surname}`, email: h.email, shares: h.shares, gross: gross[i], wht, net: gross[i] - wht };
		})
		.filter((l) => l.gross > 0);
}

/** Surplus for a period: income less expenses, before dividends. */
export async function surplusFor(db: DB, from: string, to: string) {
	const totals = await accountTotals(db, { from, to });
	const income = totals.filter((a) => a.type === 'income').reduce((s, a) => s + normalBalance(a), 0);
	const expense = totals.filter((a) => a.type === 'expense').reduce((s, a) => s + normalBalance(a), 0);
	return income - expense;
}

export async function runDividends(
	db: DB,
	o: { label: string; asOf: string; paidOn: string; basis: 'rate' | 'pool'; rateBp: number; pool: number; whtBp: number; paidVia: string; staffId: number }
) {
	const label = o.label.trim().slice(0, 80);
	if (!label) throw new BooksError('Name the run, e.g. “2026 financial year”.');
	const dup = await db.prepare('SELECT id FROM dividend_runs WHERE label = ?').bind(label).first();
	if (dup) throw new BooksError(`Dividends for “${label}” have already been paid.`);
	if (o.paidOn < o.asOf) throw new BooksError('The payment date can’t be before the shareholding date.');
	if (o.paidVia !== ACC.SAVINGS) await checkAccount(db, o.paidVia, { cash: true });
	const lines = allocate(await shareholders(db, o.asOf), o);
	if (!lines.length) throw new BooksError('No Cooperator held shares on that date, or the amounts are zero.');

	const statements: D1PreparedStatement[] = [];
	for (const l of lines) {
		const e = entryStatements(db, {
			date: o.paidOn,
			type: 'dividend',
			memo: `Dividend, ${label}${o.basis === 'rate' ? ` (${o.rateBp / 100}% on ${(l.shares / 100).toLocaleString('en-NG')} naira shares)` : ''}`,
			memberId: l.memberId,
			createdBy: o.staffId,
			lines: [
				{ account: DIVIDENDS, debit: l.gross, memberId: l.memberId },
				...(l.wht ? [{ account: WHT, credit: l.wht, memberId: l.memberId }] : []),
				o.paidVia === ACC.SAVINGS ? { account: ACC.SAVINGS, credit: l.net, memberId: l.memberId } : { account: o.paidVia, credit: l.net }
			]
		});
		statements.push(...e.statements);
	}
	const gross = lines.reduce((s, l) => s + l.gross, 0);
	const wht = lines.reduce((s, l) => s + l.wht, 0);
	statements.push(
		db
			.prepare('INSERT INTO dividend_runs (label, as_of, paid_on, basis, rate_bp, pool, wht_bp, paid_via, members, gross, wht, created_by) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
			.bind(label, o.asOf, o.paidOn, o.basis, o.basis === 'rate' ? o.rateBp : null, o.basis === 'pool' ? o.pool : null, o.whtBp, o.paidVia, lines.length, gross, wht, o.staffId)
	);
	await db.batch(statements);
	return { label, members: lines.length, gross, wht, net: gross - wht };
}
