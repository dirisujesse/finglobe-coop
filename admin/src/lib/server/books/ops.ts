/**
 * Business operations. Each one checks its rules, then posts one balanced journal entry
 * (plus any loan/investment record) in a single atomic batch. Returns the voucher number.
 */
import type { DB } from '../db/index.ts';
import { uid as newUid } from '../db/index.ts';
import { getSettings } from '../settings.ts';
import {
	ACC,
	BooksError,
	checkAccount,
	commit,
	entryStatements,
	investmentPrincipal,
	loanPosition,
	memberBalance,
	type EntryType,
	type Line
} from './ledger.ts';
import { addMonths, daysBetween } from './dates.ts';

interface Base {
	date: string;
	staffId: number;
	reference?: string;
	memo?: string;
}

interface Money extends Base {
	memberId: number;
	amount: number;
	/** Cash or bank account the money moves through. */
	via: string;
}

async function activeMember(db: DB, memberId: number) {
	const m = await db.prepare('SELECT id, member_no, category, status, first_name, surname FROM members WHERE id = ?').bind(memberId).first<{ id: number; member_no: string; category: string; status: string; first_name: string; surname: string }>();
	if (!m) throw new BooksError('Member not found.');
	if (m.status !== 'active') throw new BooksError(`This member is ${m.status}; reactivate them first.`);
	return m;
}

function positive(amount: number) {
	if (!Number.isSafeInteger(amount) || amount <= 0) throw new BooksError('Enter an amount greater than zero.');
}

async function simple(db: DB, type: EntryType, o: Money, lines: Line[]) {
	const { uid, statements } = entryStatements(db, { date: o.date, type, memo: o.memo, reference: o.reference, memberId: o.memberId, createdBy: o.staffId, lines });
	return commit(db, uid, statements);
}

// ---------------------------------------------------------------------------
// Savings, shares and fees

export async function savingsDeposit(db: DB, o: Money) {
	positive(o.amount);
	await activeMember(db, o.memberId);
	await checkAccount(db, o.via, { cash: true });
	return simple(db, 'savings_deposit', o, [
		{ account: o.via, debit: o.amount },
		{ account: ACC.SAVINGS, credit: o.amount, memberId: o.memberId }
	]);
}

export async function savingsWithdrawal(db: DB, o: Money) {
	positive(o.amount);
	await activeMember(db, o.memberId);
	await checkAccount(db, o.via, { cash: true });
	const balance = await memberBalance(db, ACC.SAVINGS, o.memberId);
	if (o.amount > balance) throw new BooksError('The withdrawal is more than the member’s savings balance.');
	return simple(db, 'savings_withdrawal', o, [
		{ account: ACC.SAVINGS, debit: o.amount, memberId: o.memberId },
		{ account: o.via, credit: o.amount }
	]);
}

export async function sharePurchase(db: DB, o: Money) {
	positive(o.amount);
	const m = await activeMember(db, o.memberId);
	if (m.category !== 'Cooperator') throw new BooksError('Only Cooperators can hold shares.');
	await checkAccount(db, o.via, { cash: true });
	return simple(db, 'share_purchase', o, [
		{ account: o.via, debit: o.amount },
		{ account: ACC.SHARES, credit: o.amount, memberId: o.memberId }
	]);
}

export async function shareRedemption(db: DB, o: Money) {
	positive(o.amount);
	await activeMember(db, o.memberId);
	await checkAccount(db, o.via, { cash: true });
	const balance = await memberBalance(db, ACC.SHARES, o.memberId);
	if (o.amount > balance) throw new BooksError('The redemption is more than the member’s shareholding.');
	return simple(db, 'share_redemption', o, [
		{ account: ACC.SHARES, debit: o.amount, memberId: o.memberId },
		{ account: o.via, credit: o.amount }
	]);
}

/** Registration fee or any other fee a member pays (credited to an income account). */
export async function feeReceived(db: DB, o: Money & { incomeAccount?: string }) {
	positive(o.amount);
	await activeMember(db, o.memberId);
	await checkAccount(db, o.via, { cash: true });
	const income = await checkAccount(db, o.incomeAccount ?? ACC.REG_FEES);
	if (income.type !== 'income') throw new BooksError('Fees must go to an income account.');
	return simple(db, 'fee', o, [
		{ account: o.via, debit: o.amount },
		{ account: income.code, credit: o.amount, memberId: o.memberId }
	]);
}

// ---------------------------------------------------------------------------
// Investments (fixed rate, simple interest)

export const termInterest = (principal: number, rateBp: number, months: number) =>
	Math.round((principal * rateBp * months) / 12 / 10_000);

interface InvestmentRow {
	id: number;
	member_id: number;
	principal: number;
	rate_bp: number;
	tenure_months: number;
	start_date: string;
	maturity_date: string;
	status: string;
	liquidation_preference: string;
}

/**
 * Interest due if an investment is liquidated on `date`. At or after maturity: the full term's
 * interest. Before maturity: interest accrued to date (actual/365) less the early-liquidation
 * charge (a percentage of the accrued interest only, never the principal).
 */
export function liquidationQuote(inv: InvestmentRow, date: string, chargeBp: number) {
	const full = termInterest(inv.principal, inv.rate_bp, inv.tenure_months);
	if (date >= inv.maturity_date) return { early: false, accrued: full, charge: 0, interest: full };
	const days = Math.max(0, daysBetween(inv.start_date, date));
	const accrued = Math.min(full, Math.round((inv.principal * inv.rate_bp * days) / 365 / 10_000));
	const charge = Math.round((accrued * chargeBp) / 10_000);
	return { early: true, accrued, charge, interest: accrued - charge };
}

export async function openInvestment(
	db: DB,
	o: Money & { tenureMonths: number; rateBp?: number; liquidationPreference?: string }
) {
	positive(o.amount);
	await activeMember(db, o.memberId);
	await checkAccount(db, o.via, { cash: true });
	if (![3, 6, 12].includes(o.tenureMonths)) throw new BooksError('Tenure must be 3, 6 or 12 months.');
	const rateBp = o.rateBp ?? (await getSettings(db)).investment_rate_bp;
	const invUid = newUid();
	const { uid, statements } = entryStatements(db, {
		date: o.date,
		type: 'investment_open',
		memo: o.memo || `${o.tenureMonths}-month investment at ${rateBp / 100}% p.a.`,
		reference: o.reference,
		memberId: o.memberId,
		createdBy: o.staffId,
		lines: [
			{ account: o.via, debit: o.amount },
			{ account: ACC.INVESTMENTS, credit: o.amount, memberId: o.memberId, investmentUid: invUid }
		]
	});
	const insert = db
		.prepare(
			'INSERT INTO investments (uid, member_id, principal, rate_bp, tenure_months, start_date, maturity_date, liquidation_preference) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
		)
		.bind(invUid, o.memberId, o.amount, rateBp, o.tenureMonths, o.date, addMonths(o.date, o.tenureMonths), o.liquidationPreference ?? 'At maturity');
	return commit(db, uid, [insert, ...statements]);
}

async function activeInvestment(db: DB, id: number) {
	const inv = await db.prepare('SELECT * FROM investments WHERE id = ?').bind(id).first<InvestmentRow>();
	if (!inv) throw new BooksError('Investment not found.');
	if (inv.status !== 'active') throw new BooksError(`This investment is already ${inv.status.replace('_', ' ')}.`);
	return inv;
}

export async function liquidateInvestment(db: DB, o: Base & { investmentId: number; via: string }) {
	const inv = await activeInvestment(db, o.investmentId);
	await checkAccount(db, o.via, { cash: true });
	if (o.date < inv.start_date) throw new BooksError('The liquidation date is before the investment started.');
	const { early_liquidation_charge_bp } = await getSettings(db);
	const q = liquidationQuote(inv, o.date, early_liquidation_charge_bp);
	const principal = await investmentPrincipal(db, inv.id);
	const lines: Line[] = [{ account: ACC.INVESTMENTS, debit: principal, memberId: inv.member_id, investmentId: inv.id }];
	if (q.interest > 0) lines.push({ account: ACC.INVESTOR_INTEREST, debit: q.interest, memberId: inv.member_id, investmentId: inv.id });
	lines.push({ account: o.via, credit: principal + q.interest });
	const memo =
		o.memo ||
		(q.early
			? `Early liquidation: accrued interest ${q.accrued / 100} less ${early_liquidation_charge_bp / 100}% charge ${q.charge / 100}`
			: 'Liquidated at maturity');
	const { uid, statements } = entryStatements(db, { date: o.date, type: 'investment_liquidation', memo, reference: o.reference, memberId: inv.member_id, createdBy: o.staffId, lines });
	const update = db
		.prepare("UPDATE investments SET status = 'liquidated', closed_on = ?, interest_paid = ? WHERE id = ? AND status = 'active'")
		.bind(o.date, q.interest, inv.id);
	return commit(db, uid, [...statements, update]);
}

/** At or after maturity: principal plus interest becomes a new investment. No cash moves. */
export async function rolloverInvestment(db: DB, o: Base & { investmentId: number; tenureMonths: number }) {
	const inv = await activeInvestment(db, o.investmentId);
	if (o.date < inv.maturity_date) throw new BooksError('An investment can only be rolled over at or after maturity.');
	if (![3, 6, 12].includes(o.tenureMonths)) throw new BooksError('Tenure must be 3, 6 or 12 months.');
	const settings = await getSettings(db);
	const interest = termInterest(inv.principal, inv.rate_bp, inv.tenure_months);
	const principal = await investmentPrincipal(db, inv.id);
	const newUidValue = newUid();
	const lines: Line[] = [{ account: ACC.INVESTMENTS, debit: principal, memberId: inv.member_id, investmentId: inv.id }];
	if (interest > 0) lines.push({ account: ACC.INVESTOR_INTEREST, debit: interest, memberId: inv.member_id, investmentId: inv.id });
	lines.push({ account: ACC.INVESTMENTS, credit: principal + interest, memberId: inv.member_id, investmentUid: newUidValue });
	const { uid, statements } = entryStatements(db, {
		date: o.date,
		type: 'investment_rollover',
		memo: o.memo || `Rolled over principal and interest for ${o.tenureMonths} months`,
		reference: o.reference,
		memberId: inv.member_id,
		createdBy: o.staffId,
		lines
	});
	return commit(db, uid, [
		db
			.prepare(
				'INSERT INTO investments (uid, member_id, principal, rate_bp, tenure_months, start_date, maturity_date, liquidation_preference) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
			)
			.bind(newUidValue, inv.member_id, principal + interest, settings.investment_rate_bp, o.tenureMonths, o.date, addMonths(o.date, o.tenureMonths), inv.liquidation_preference),
		...statements,
		db
			.prepare("UPDATE investments SET status = 'rolled_over', closed_on = ?, interest_paid = ?, rolled_into = (SELECT id FROM investments WHERE uid = ?) WHERE id = ?")
			.bind(o.date, interest, newUidValue, inv.id)
	]);
}

// ---------------------------------------------------------------------------
// Loans (flat rate). Per the bye-laws a member can't borrow more than they've contributed.

export const loanInterest = (principal: number, rateBp: number, months: number) => termInterest(principal, rateBp, months);

/** How much more a member may borrow: contributions × limit% − principal still owed. */
export async function loanCapacity(db: DB, memberId: number) {
	const { loan_limit_percent } = await getSettings(db);
	const savings = await memberBalance(db, ACC.SAVINGS, memberId);
	const shares = await memberBalance(db, ACC.SHARES, memberId);
	const r = await db
		.prepare(
			`SELECT COALESCE(SUM(l.debit - l.credit), 0) AS owed FROM journal_lines l
			 JOIN loans ln ON ln.id = l.loan_id WHERE l.account = ? AND ln.member_id = ? AND ln.status = 'active'`
		)
		.bind(ACC.LOANS, memberId)
		.first<{ owed: number }>();
	const owed = r?.owed ?? 0;
	const limit = Math.floor(((savings + shares) * loan_limit_percent) / 100);
	return { savings, shares, owed, limit, available: Math.max(0, limit - owed) };
}

export async function disburseLoan(
	db: DB,
	o: Money & { tenureMonths: number; rateBp?: number; purpose?: string; requestId?: number }
) {
	positive(o.amount);
	await activeMember(db, o.memberId);
	await checkAccount(db, o.via, { cash: true });
	if (!Number.isInteger(o.tenureMonths) || o.tenureMonths < 1 || o.tenureMonths > 60) throw new BooksError('Tenure must be between 1 and 60 months.');
	const cap = await loanCapacity(db, o.memberId);
	if (o.amount > cap.available) {
		throw new BooksError(`This member can borrow at most ${(cap.available / 100).toLocaleString('en-NG')} naira (their contributions, less loans still owed).`);
	}
	const rateBp = o.rateBp ?? (await getSettings(db)).loan_rate_bp;
	const interest = loanInterest(o.amount, rateBp, o.tenureMonths);
	const loanUid = newUid();
	const { uid, statements } = entryStatements(db, {
		date: o.date,
		type: 'loan_disbursement',
		memo: o.memo || `${o.tenureMonths}-month loan at ${rateBp / 100}% flat p.a.${o.purpose ? ` · ${o.purpose}` : ''}`,
		reference: o.reference,
		memberId: o.memberId,
		createdBy: o.staffId,
		lines: [
			{ account: ACC.LOANS, debit: o.amount, memberId: o.memberId, loanUid },
			{ account: o.via, credit: o.amount }
		]
	});
	const insert = db
		.prepare('INSERT INTO loans (uid, member_id, principal, rate_bp, tenure_months, total_interest, disbursed_on, purpose) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
		.bind(loanUid, o.memberId, o.amount, rateBp, o.tenureMonths, interest, o.date, (o.purpose ?? '').slice(0, 200));
	// When paying out an approved request, mark it disbursed in the same atomic batch.
	const link = o.requestId
		? [
				db
					.prepare("UPDATE loan_requests SET status = 'disbursed', loan_id = (SELECT id FROM loans WHERE uid = ?) WHERE id = ? AND status = 'approved'")
					.bind(loanUid, o.requestId)
			]
		: [];
	return commit(db, uid, [insert, ...statements, ...link]);
}

/**
 * Splits a repayment between principal and interest in proportion to what remains of each,
 * so every payment carries its fair share of the flat interest. The final payment clears both.
 */
export function splitRepayment(amount: number, principalLeft: number, interestLeft: number) {
	const due = principalLeft + interestLeft;
	if (amount > due) throw new BooksError(`The payment is more than the ${(due / 100).toLocaleString('en-NG')} naira still owed on this loan.`);
	const interest = amount === due ? interestLeft : Math.round((amount * interestLeft) / due);
	return { interest, principal: amount - interest };
}

export async function repayLoan(db: DB, o: Base & { loanId: number; amount: number; via: string }) {
	positive(o.amount);
	const loan = await db.prepare('SELECT * FROM loans WHERE id = ?').bind(o.loanId).first<{ id: number; member_id: number; total_interest: number; status: string; disbursed_on: string }>();
	if (!loan) throw new BooksError('Loan not found.');
	if (loan.status !== 'active') throw new BooksError(`This loan is ${loan.status}.`);
	if (o.date < loan.disbursed_on) throw new BooksError('The payment date is before the loan was disbursed.');
	await checkAccount(db, o.via, { cash: true });
	const pos = await loanPosition(db, loan.id);
	const interestLeft = Math.max(0, loan.total_interest - pos.interestReceived);
	const split = splitRepayment(o.amount, pos.principalOutstanding, interestLeft);
	const lines: Line[] = [{ account: o.via, debit: o.amount }];
	if (split.principal > 0) lines.push({ account: ACC.LOANS, credit: split.principal, memberId: loan.member_id, loanId: loan.id });
	if (split.interest > 0) lines.push({ account: ACC.LOAN_INTEREST, credit: split.interest, memberId: loan.member_id, loanId: loan.id });
	const { uid, statements } = entryStatements(db, {
		date: o.date,
		type: 'loan_repayment',
		memo: o.memo || `Principal ${split.principal / 100}, interest ${split.interest / 100}`,
		reference: o.reference,
		memberId: loan.member_id,
		createdBy: o.staffId,
		lines
	});
	const cleared = o.amount === pos.principalOutstanding + interestLeft;
	return commit(db, uid, [
		...statements,
		...(cleared ? [db.prepare("UPDATE loans SET status = 'repaid', closed_on = ? WHERE id = ?").bind(o.date, loan.id)] : [])
	]);
}

// ---------------------------------------------------------------------------
// General bookkeeping

/** Other income received or an expense paid, through a cash/bank account. */
export async function cashbook(db: DB, o: Base & { kind: 'income' | 'expense'; account: string; amount: number; via: string; memberId?: number | null }) {
	positive(o.amount);
	const acc = await checkAccount(db, o.account);
	if (acc.type !== o.kind) throw new BooksError(`Choose an ${o.kind} account.`);
	await checkAccount(db, o.via, { cash: true });
	const lines: Line[] =
		o.kind === 'income'
			? [{ account: o.via, debit: o.amount }, { account: acc.code, credit: o.amount, memberId: o.memberId }]
			: [{ account: acc.code, debit: o.amount, memberId: o.memberId }, { account: o.via, credit: o.amount }];
	const { uid, statements } = entryStatements(db, { date: o.date, type: o.kind, memo: o.memo, reference: o.reference, memberId: o.memberId, createdBy: o.staffId, lines });
	return commit(db, uid, statements);
}

/** Free-form balanced journal (administrators), e.g. transfers between bank accounts or adjustments. */
export async function manualJournal(db: DB, o: Base & { lines: { account: string; debit: number; credit: number; memberId?: number | null }[] }) {
	const memberAccounts: string[] = [ACC.SAVINGS, ACC.SHARES, ACC.INVESTMENTS, ACC.LOANS];
	for (const l of o.lines) {
		await checkAccount(db, l.account);
		if (memberAccounts.includes(l.account)) {
			throw new BooksError('Member savings, shares, investments and loans can only change through their own forms, so their records stay consistent.');
		}
	}
	const { uid, statements } = entryStatements(db, {
		date: o.date,
		type: 'journal',
		memo: o.memo,
		reference: o.reference,
		createdBy: o.staffId,
		lines: o.lines.map((l) => ({ account: l.account, debit: l.debit || undefined, credit: l.credit || undefined, memberId: l.memberId }))
	});
	return commit(db, uid, statements);
}

/**
 * Reverses an entry with an equal and opposite one (the original stays in the books, marked
 * reversed) and undoes the entry's effect on loan / investment records.
 */
export async function reverseEntry(db: DB, o: Base & { entryId: number }) {
	const e = await db.prepare('SELECT * FROM journal_entries WHERE id = ?').bind(o.entryId).first<{ id: number; type: EntryType; member_id: number | null; reversed_by: number | null; reverses: number | null; entry_date: string }>();
	if (!e) throw new BooksError('Entry not found.');
	if (e.reversed_by) throw new BooksError('This entry has already been reversed.');
	if (e.type === 'reversal') throw new BooksError('A reversal can’t itself be reversed; post a new entry instead.');
	if (o.date < e.entry_date) throw new BooksError('The reversal date can’t be before the original entry.');
	const { results: lines } = await db.prepare('SELECT * FROM journal_lines WHERE entry_id = ?').bind(e.id).all<{ account: string; member_id: number | null; loan_id: number | null; investment_id: number | null; debit: number; credit: number }>();

	const loanId = lines.find((l) => l.loan_id)?.loan_id ?? null;
	const invIds = [...new Set(lines.map((l) => l.investment_id).filter((x): x is number => x !== null))];
	const extra = [];

	if (e.type === 'loan_disbursement' && loanId) {
		const others = await db.prepare("SELECT COUNT(*) AS n FROM journal_entries je JOIN journal_lines jl ON jl.entry_id = je.id WHERE jl.loan_id = ? AND je.id != ? AND je.reversed_by IS NULL AND je.type != 'reversal'").bind(loanId, e.id).first<{ n: number }>();
		if (others && others.n > 0) throw new BooksError('Reverse this loan’s repayments first.');
		extra.push(db.prepare("UPDATE loans SET status = 'cancelled', closed_on = ? WHERE id = ?").bind(o.date, loanId));
	}
	if (e.type === 'loan_repayment' && loanId) {
		extra.push(db.prepare("UPDATE loans SET status = 'active', closed_on = NULL WHERE id = ? AND status = 'repaid'").bind(loanId));
	}
	if (e.type === 'investment_open' && invIds[0]) {
		const inv = await db.prepare('SELECT status FROM investments WHERE id = ?').bind(invIds[0]).first<{ status: string }>();
		if (inv?.status !== 'active') throw new BooksError('Reverse the investment’s liquidation or rollover first.');
		extra.push(db.prepare("UPDATE investments SET status = 'cancelled', closed_on = ? WHERE id = ?").bind(o.date, invIds[0]));
	}
	if (e.type === 'investment_liquidation' && invIds[0]) {
		extra.push(db.prepare("UPDATE investments SET status = 'active', closed_on = NULL, interest_paid = 0 WHERE id = ?").bind(invIds[0]));
	}
	if (e.type === 'investment_rollover') {
		const old = await db.prepare('SELECT id, rolled_into FROM investments WHERE id IN (' + invIds.map(() => '?').join(',') + ") AND status = 'rolled_over'").bind(...invIds).first<{ id: number; rolled_into: number }>();
		if (old) {
			const next = await db.prepare('SELECT status FROM investments WHERE id = ?').bind(old.rolled_into).first<{ status: string }>();
			if (next?.status !== 'active') throw new BooksError('The new investment has already been closed; reverse that first.');
			extra.push(db.prepare("UPDATE investments SET status = 'cancelled', closed_on = ? WHERE id = ?").bind(o.date, old.rolled_into));
			extra.push(db.prepare("UPDATE investments SET status = 'active', closed_on = NULL, interest_paid = 0, rolled_into = NULL WHERE id = ?").bind(old.id));
		}
	}

	const { uid, statements } = entryStatements(db, {
		date: o.date,
		type: 'reversal',
		memo: o.memo || `Reversal of voucher #${e.id}`,
		reference: o.reference,
		memberId: e.member_id,
		createdBy: o.staffId,
		reverses: e.id,
		lines: lines.map((l) => ({
			account: l.account,
			debit: l.credit || undefined,
			credit: l.debit || undefined,
			memberId: l.member_id,
			loanId: l.loan_id,
			investmentId: l.investment_id
		}))
	});
	return commit(db, uid, [
		...statements,
		db.prepare('UPDATE journal_entries SET reversed_by = (SELECT id FROM journal_entries WHERE uid = ?) WHERE id = ? AND reversed_by IS NULL').bind(uid, e.id),
		...extra
	]);
}
