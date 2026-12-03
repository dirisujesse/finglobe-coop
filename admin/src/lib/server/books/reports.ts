import type { DB } from '../db/index.ts';
import { ACC } from './ledger.ts';
import { addMonths } from './dates.ts';

export interface AccountBalance {
	code: string;
	name: string;
	type: 'asset' | 'liability' | 'equity' | 'income' | 'expense';
	is_cash: number;
	active: number;
	debit: number;
	credit: number;
}

/** Debit/credit totals per account up to a date (inclusive), optionally from a start date. */
export async function accountTotals(db: DB, opts: { to: string; from?: string }) {
	const { results } = await db
		.prepare(
			`SELECT a.code, a.name, a.type, a.is_cash, a.active,
				COALESCE(SUM(l.debit), 0) AS debit, COALESCE(SUM(l.credit), 0) AS credit
			 FROM accounts a
			 LEFT JOIN journal_lines l ON l.account = a.code
				AND l.entry_id IN (SELECT id FROM journal_entries WHERE entry_date <= ?1 AND entry_date >= ?2)
			 GROUP BY a.code ORDER BY a.code`
		)
		.bind(opts.to, opts.from ?? '0000-01-01')
		.all<AccountBalance>();
	return results;
}

/** Positive when the account has its normal balance (debit for assets/expenses, credit otherwise). */
export const normalBalance = (a: Pick<AccountBalance, 'type' | 'debit' | 'credit'>) =>
	a.type === 'asset' || a.type === 'expense' ? a.debit - a.credit : a.credit - a.debit;

export async function dashboard(db: DB, today: string) {
	const totals = await accountTotals(db, { to: '9999-12-31' });
	const bal = (code: string) => {
		const a = totals.find((t) => t.code === code);
		return a ? normalBalance(a) : 0;
	};
	const cash = totals.filter((t) => t.is_cash).reduce((s, a) => s + normalBalance(a), 0);
	const yearStart = today.slice(0, 4) + '-01-01';
	const ytd = await accountTotals(db, { from: yearStart, to: today });
	const income = ytd.filter((a) => a.type === 'income').reduce((s, a) => s + normalBalance(a), 0);
	const expense = ytd.filter((a) => a.type === 'expense').reduce((s, a) => s + normalBalance(a), 0);

	const counts = await db
		.prepare(
			`SELECT
				(SELECT COUNT(*) FROM members WHERE status = 'active') AS members,
				(SELECT COUNT(*) FROM members WHERE status = 'active' AND category = 'Cooperator') AS cooperators,
				(SELECT COUNT(*) FROM applications WHERE status = 'pending') AS pending,
				(SELECT COUNT(*) FROM loans WHERE status = 'active') AS active_loans,
				(SELECT COUNT(*) FROM investments WHERE status = 'active') AS active_investments`
		)
		.first<{ members: number; cooperators: number; pending: number; active_loans: number; active_investments: number }>();

	const { results: maturing } = await db
		.prepare(
			`SELECT i.id, i.principal, i.rate_bp, i.tenure_months, i.maturity_date, m.id AS member_id, m.member_no, m.first_name, m.surname
			 FROM investments i JOIN members m ON m.id = i.member_id
			 WHERE i.status = 'active' AND i.maturity_date <= ? ORDER BY i.maturity_date LIMIT 10`
		)
		.bind(addMonths(today, 1))
		.all<{ id: number; principal: number; rate_bp: number; tenure_months: number; maturity_date: string; member_id: number; member_no: string; first_name: string; surname: string }>();

	return {
		cash,
		savings: bal(ACC.SAVINGS),
		investments: bal(ACC.INVESTMENTS),
		shares: bal(ACC.SHARES),
		loans: bal(ACC.LOANS),
		incomeYtd: income,
		expenseYtd: expense,
		counts: counts ?? { members: 0, cooperators: 0, pending: 0, active_loans: 0, active_investments: 0 },
		maturing,
		overdue: (await loanBook(db, today)).filter((l) => l.arrears > 0)
	};
}

export interface MemberPosition {
	savings: number;
	shares: number;
	investments: number;
	loans: number;
}

export async function memberPosition(db: DB, memberId: number): Promise<MemberPosition> {
	const r = await db
		.prepare(
			`SELECT
				COALESCE(SUM(CASE WHEN account = ?1 THEN credit - debit END), 0) AS savings,
				COALESCE(SUM(CASE WHEN account = ?2 THEN credit - debit END), 0) AS shares,
				COALESCE(SUM(CASE WHEN account = ?3 THEN credit - debit END), 0) AS investments,
				COALESCE(SUM(CASE WHEN account = ?4 THEN debit - credit END), 0) AS loans
			 FROM journal_lines WHERE member_id = ?5`
		)
		.bind(ACC.SAVINGS, ACC.SHARES, ACC.INVESTMENTS, ACC.LOANS, memberId)
		.first<MemberPosition>();
	return r ?? { savings: 0, shares: 0, investments: 0, loans: 0 };
}

export interface LoanView {
	id: number;
	member_id: number;
	member_no: string;
	first_name: string;
	surname: string;
	principal: number;
	rate_bp: number;
	tenure_months: number;
	total_interest: number;
	disbursed_on: string;
	purpose: string;
	status: string;
	closed_on: string | null;
	principal_outstanding: number;
	interest_received: number;
	/** Totals expected to have been paid by `today` under the instalment schedule. */
	due_to_date: number;
	paid: number;
	arrears: number;
	outstanding: number;
	instalment: number;
	next_due: string | null;
}

/** Equal monthly instalments of principal + flat interest, first due one month after disbursement. */
export function schedule(l: { principal: number; total_interest: number; tenure_months: number; disbursed_on: string }) {
	const total = l.principal + l.total_interest;
	const base = Math.floor(total / l.tenure_months);
	return Array.from({ length: l.tenure_months }, (_, i) => ({
		n: i + 1,
		due: addMonths(l.disbursed_on, i + 1),
		amount: i === l.tenure_months - 1 ? total - base * (l.tenure_months - 1) : base
	}));
}

export async function loanBook(db: DB, today: string, where = "ln.status = 'active'", params: unknown[] = []): Promise<LoanView[]> {
	const { results } = await db
		.prepare(
			`SELECT ln.*, m.member_no, m.first_name, m.surname,
				COALESCE((SELECT SUM(debit - credit) FROM journal_lines WHERE loan_id = ln.id AND account = '${ACC.LOANS}'), 0) AS principal_outstanding,
				COALESCE((SELECT SUM(credit - debit) FROM journal_lines WHERE loan_id = ln.id AND account = '${ACC.LOAN_INTEREST}'), 0) + ln.opening_interest_paid AS interest_received
			 FROM loans ln JOIN members m ON m.id = ln.member_id WHERE ${where} ORDER BY ln.disbursed_on DESC, ln.id DESC`
		)
		.bind(...params)
		.all<Omit<LoanView, 'due_to_date' | 'paid' | 'arrears' | 'outstanding' | 'instalment' | 'next_due'>>();
	return results.map((l) => {
		const sched = schedule(l);
		const dueToDate = sched.filter((s) => s.due <= today).reduce((s, x) => s + x.amount, 0);
		const paid = l.principal - l.principal_outstanding + l.interest_received;
		const outstanding = l.status === 'active' ? l.principal_outstanding + (l.total_interest - l.interest_received) : 0;
		let cumulative = 0;
		const next = sched.find((s) => (cumulative += s.amount) > paid);
		return {
			...l,
			due_to_date: dueToDate,
			paid,
			arrears: l.status === 'active' ? Math.max(0, dueToDate - paid) : 0,
			outstanding,
			instalment: sched[0]?.amount ?? 0,
			next_due: l.status === 'active' ? (next?.due ?? null) : null
		};
	});
}

export interface StatementLine {
	entry_id: number;
	entry_date: string;
	type: string;
	memo: string;
	reference: string;
	reversed_by: number | null;
	reverses: number | null;
	account: string;
	account_name: string;
	debit: number;
	credit: number;
	loan_id: number | null;
	investment_id: number | null;
}

/** All of a member's ledger lines (savings, shares, investments, loans, fees) between two dates. */
export async function memberStatement(db: DB, memberId: number, from: string, to: string) {
	const { results } = await db
		.prepare(
			`SELECT e.id AS entry_id, e.entry_date, e.type, e.memo, e.reference, e.reversed_by, e.reverses,
				l.account, a.name AS account_name, l.debit, l.credit, l.loan_id, l.investment_id
			 FROM journal_lines l JOIN journal_entries e ON e.id = l.entry_id JOIN accounts a ON a.code = l.account
			 WHERE l.member_id = ? AND e.entry_date BETWEEN ? AND ?
			 ORDER BY e.entry_date, e.id, l.id`
		)
		.bind(memberId, from, to)
		.all<StatementLine>();
	return results;
}

export interface JournalRow {
	id: number;
	entry_date: string;
	type: string;
	memo: string;
	reference: string;
	member_id: number | null;
	member_no: string | null;
	member_name: string | null;
	reverses: number | null;
	reversed_by: number | null;
	created_by_email: string;
	created_at: string;
	amount: number;
}

export async function journal(db: DB, f: { from: string; to: string; type?: string; memberId?: number; limit: number; offset: number }) {
	const where = ['e.entry_date BETWEEN ? AND ?'];
	const params: unknown[] = [f.from, f.to];
	if (f.type) {
		where.push('e.type = ?');
		params.push(f.type);
	}
	if (f.memberId) {
		where.push('e.member_id = ?');
		params.push(f.memberId);
	}
	const { results } = await db
		.prepare(
			`SELECT e.id, e.entry_date, e.type, e.memo, e.reference, e.member_id, e.reverses, e.reversed_by, e.created_at,
				m.member_no, CASE WHEN m.id IS NULL THEN NULL ELSE m.first_name || ' ' || m.surname END AS member_name,
				s.email AS created_by_email,
				(SELECT SUM(debit) FROM journal_lines WHERE entry_id = e.id) AS amount
			 FROM journal_entries e LEFT JOIN members m ON m.id = e.member_id JOIN staff s ON s.id = e.created_by
			 WHERE ${where.join(' AND ')} ORDER BY e.entry_date DESC, e.id DESC LIMIT ? OFFSET ?`
		)
		.bind(...params, f.limit, f.offset)
		.all<JournalRow>();
	return results;
}

export async function entryDetail(db: DB, id: number) {
	const entry = await db
		.prepare(
			`SELECT e.*, s.email AS created_by_email, m.member_no, m.first_name, m.surname
			 FROM journal_entries e JOIN staff s ON s.id = e.created_by LEFT JOIN members m ON m.id = e.member_id WHERE e.id = ?`
		)
		.bind(id)
		.first<JournalRow & { uid: string; first_name: string | null; surname: string | null }>();
	if (!entry) return null;
	const { results: lines } = await db
		.prepare('SELECT l.*, a.name AS account_name FROM journal_lines l JOIN accounts a ON a.code = l.account WHERE l.entry_id = ? ORDER BY l.id')
		.bind(id)
		.all<{ id: number; account: string; account_name: string; member_id: number | null; loan_id: number | null; investment_id: number | null; debit: number; credit: number }>();
	return { entry, lines };
}

// ---------------------------------------------------------------------------
// Dashboard trends

/** The last `n` calendar months as 'YYYY-MM', oldest first, ending with the month of `today`. */
export function lastMonths(today: string, n = 12) {
	const [y, m] = today.split('-').map(Number);
	return Array.from({ length: n }, (_, i) => {
		const t = y * 12 + (m - 1) - (n - 1 - i);
		return `${Math.floor(t / 12)}-${String((t % 12) + 1).padStart(2, '0')}`;
	});
}

/**
 * Money received into and paid out of cash and bank accounts per month. Reversed entries and the
 * reversals themselves are left out, so a corrected mistake doesn't inflate both sides.
 */
export async function monthlyCashflow(db: DB, today: string, n = 12) {
	const months = lastMonths(today, n);
	const { results } = await db
		.prepare(
			`SELECT substr(e.entry_date, 1, 7) AS month, SUM(l.debit) AS cash_in, SUM(l.credit) AS cash_out
			 FROM journal_lines l JOIN journal_entries e ON e.id = l.entry_id JOIN accounts a ON a.code = l.account
			 WHERE a.is_cash = 1 AND e.entry_date >= ? AND e.entry_date <= ? AND e.reversed_by IS NULL AND e.type != 'reversal'
			 GROUP BY month`
		)
		.bind(months[0] + '-01', today)
		.all<{ month: string; cash_in: number; cash_out: number }>();
	const by = new Map(results.map((r) => [r.month, r]));
	return months.map((month) => ({ month, in: by.get(month)?.cash_in ?? 0, out: by.get(month)?.cash_out ?? 0 }));
}

/** Total member savings at the end of each month. */
export async function savingsTrend(db: DB, today: string, n = 12) {
	const months = lastMonths(today, n);
	const start = months[0] + '-01';
	const opening = await db
		.prepare(`SELECT COALESCE(SUM(l.credit - l.debit), 0) AS b FROM journal_lines l JOIN journal_entries e ON e.id = l.entry_id WHERE l.account = '${ACC.SAVINGS}' AND e.entry_date < ?`)
		.bind(start)
		.first<{ b: number }>();
	const { results } = await db
		.prepare(
			`SELECT substr(e.entry_date, 1, 7) AS month, SUM(l.credit - l.debit) AS net
			 FROM journal_lines l JOIN journal_entries e ON e.id = l.entry_id
			 WHERE l.account = '${ACC.SAVINGS}' AND e.entry_date >= ? AND e.entry_date <= ? GROUP BY month`
		)
		.bind(start, today)
		.all<{ month: string; net: number }>();
	const by = new Map(results.map((r) => [r.month, r.net]));
	let balance = opening?.b ?? 0;
	return months.map((month) => {
		balance += by.get(month) ?? 0;
		return { month, value: balance };
	});
}
