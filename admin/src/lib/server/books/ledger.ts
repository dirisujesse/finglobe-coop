/**
 * Double-entry ledger. Every money movement is a journal entry (voucher) whose lines balance:
 * total debits = total credits. Balances are always derived from the lines, never stored,
 * so the books can't drift out of agreement. Mistakes are fixed by reversing entries, not by
 * editing or deleting them.
 *
 * Normal balances: assets and expenses are debit; liabilities, equity and income are credit.
 */
import type { D1PreparedStatement } from '@cloudflare/workers-types/index.ts';
import type { DB } from '../db/index.ts';
import { uid as newUid } from '../db/index.ts';

/** Accounts the app posts to. Codes match the seeded chart of accounts. */
export const ACC = {
	CASH: '1000',
	BANK: '1010',
	LOANS: '1100',
	SAVINGS: '2000',
	INVESTMENTS: '2100',
	SHARES: '3000',
	SURPLUS: '3100',
	OPENING: '3200',
	LOAN_INTEREST: '4000',
	REG_FEES: '4100',
	OTHER_INCOME: '4200',
	INVESTOR_INTEREST: '5000',
	OPEX: '5100'
} as const;

export type EntryType =
	| 'savings_deposit'
	| 'savings_withdrawal'
	| 'share_purchase'
	| 'share_redemption'
	| 'fee'
	| 'investment_open'
	| 'investment_liquidation'
	| 'investment_rollover'
	| 'loan_disbursement'
	| 'loan_repayment'
	| 'income'
	| 'expense'
	| 'journal'
	| 'reversal'
	| 'opening_balance'
	| 'dividend';

export { ENTRY_LABELS } from '#lib/backoffice.ts';

export interface Line {
	account: string;
	debit?: number;
	credit?: number;
	memberId?: number | null;
	/** Link to a member by number instead (e.g. one inserted in the same batch). */
	memberNo?: string;
	/** Link to a loan by id, or by the uid of a loan inserted in the same batch. */
	loanId?: number | null;
	loanUid?: string;
	investmentId?: number | null;
	investmentUid?: string;
}

export interface EntryInput {
	date: string;
	type: EntryType;
	memo?: string;
	reference?: string;
	memberId?: number | null;
	memberNo?: string;
	createdBy: number;
	reverses?: number;
	lines: Line[];
}

export class BooksError extends Error {}

/** Builds the statements for one balanced journal entry (to be run inside a db.batch). */
export function entryStatements(db: DB, e: EntryInput): { uid: string; statements: D1PreparedStatement[] } {
	if (!/^\d{4}-\d{2}-\d{2}$/.test(e.date)) throw new BooksError('Invalid entry date.');
	let dr = 0;
	let cr = 0;
	for (const l of e.lines) {
		const d = l.debit ?? 0;
		const c = l.credit ?? 0;
		if (!Number.isSafeInteger(d) || !Number.isSafeInteger(c) || d < 0 || c < 0 || (d > 0) === (c > 0)) {
			throw new BooksError('Each line needs either a debit or a credit amount.');
		}
		dr += d;
		cr += c;
	}
	if (dr !== cr || dr === 0) throw new BooksError('The entry does not balance: debits must equal credits.');

	const uid = newUid();
	const statements = [
		db
			.prepare(
				`INSERT INTO journal_entries (uid, entry_date, type, memo, reference, member_id, reverses, created_by)
				 VALUES (?, ?, ?, ?, ?, COALESCE(?, (SELECT id FROM members WHERE member_no = ?)), ?, ?)`
			)
			.bind(uid, e.date, e.type, (e.memo ?? '').slice(0, 500), (e.reference ?? '').slice(0, 120), e.memberId ?? null, e.memberNo ?? null, e.reverses ?? null, e.createdBy),
		...e.lines.map((l) =>
			db
				.prepare(
					`INSERT INTO journal_lines (entry_id, account, member_id, loan_id, investment_id, debit, credit) VALUES (
						(SELECT id FROM journal_entries WHERE uid = ?),
						?, COALESCE(?, (SELECT id FROM members WHERE member_no = ?)),
						COALESCE(?, (SELECT id FROM loans WHERE uid = ?)),
						COALESCE(?, (SELECT id FROM investments WHERE uid = ?)),
						?, ?)`
				)
				.bind(
					uid,
					l.account,
					l.memberId ?? null,
					l.memberNo ?? null,
					l.loanId ?? null,
					l.loanUid ?? null,
					l.investmentId ?? null,
					l.investmentUid ?? null,
					l.debit ?? 0,
					l.credit ?? 0
				)
		)
	];
	return { uid, statements };
}

/** Posts statements atomically and returns the new voucher number. */
export async function commit(db: DB, uid: string, statements: D1PreparedStatement[]) {
	await db.batch(statements);
	const row = await db.prepare('SELECT id FROM journal_entries WHERE uid = ?').bind(uid).first<{ id: number }>();
	return row!.id;
}

// ---------------------------------------------------------------------------
// Balances

/** Credit-normal balance of an account for one member (savings, shares, investments). */
export async function memberBalance(db: DB, account: string, memberId: number) {
	const r = await db
		.prepare('SELECT COALESCE(SUM(credit - debit), 0) AS b FROM journal_lines WHERE account = ? AND member_id = ?')
		.bind(account, memberId)
		.first<{ b: number }>();
	return r?.b ?? 0;
}

/** Outstanding principal and interest received for a loan. */
export async function loanPosition(db: DB, loanId: number) {
	const r = await db
		.prepare(
			`SELECT
				COALESCE(SUM(CASE WHEN account = ?1 THEN debit - credit END), 0) AS principal_outstanding,
				COALESCE(SUM(CASE WHEN account = ?2 THEN credit - debit END), 0) AS interest_received
			 FROM journal_lines WHERE loan_id = ?3`
		)
		.bind(ACC.LOANS, ACC.LOAN_INTEREST, loanId)
		.first<{ principal_outstanding: number; interest_received: number }>();
	const loan = await db.prepare('SELECT opening_interest_paid FROM loans WHERE id = ?').bind(loanId).first<{ opening_interest_paid: number }>();
	return {
		principalOutstanding: r?.principal_outstanding ?? 0,
		// includes interest the member paid before the loan was imported
		interestReceived: (r?.interest_received ?? 0) + (loan?.opening_interest_paid ?? 0)
	};
}

export async function investmentPrincipal(db: DB, investmentId: number) {
	const r = await db
		.prepare('SELECT COALESCE(SUM(credit - debit), 0) AS b FROM journal_lines WHERE account = ? AND investment_id = ?')
		.bind(ACC.INVESTMENTS, investmentId)
		.first<{ b: number }>();
	return r?.b ?? 0;
}

/** Validates that an account exists, is active and (optionally) is a cash/bank account. */
export async function checkAccount(db: DB, code: string, opts: { cash?: boolean } = {}) {
	const a = await db.prepare('SELECT code, name, type, is_cash, active FROM accounts WHERE code = ?').bind(code).first<{ code: string; name: string; type: string; is_cash: number; active: number }>();
	if (!a || !a.active) throw new BooksError(`Account ${code} doesn't exist or is retired.`);
	if (opts.cash && !a.is_cash) throw new BooksError('Choose a cash or bank account for the money movement.');
	return a;
}
