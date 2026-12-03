/**
 * Bringing existing records into the back office from spreadsheets (CSV).
 *
 * Each import is validated row by row and previewed first; committing then runs as ONE atomic
 * batch, so an import either goes in completely or not at all. Opening balances are posted
 * against the "Opening balances" equity account (3200), so the books balance from day one.
 */
import type { D1PreparedStatement } from '@cloudflare/workers-types/index.ts';
import { parseNaira } from '@finglobe/shared/money.ts';
import type { DB } from '../db/index.ts';
import { uid as newUid } from '../db/index.ts';
import { ACC, entryStatements } from '../books/ledger.ts';
import { addMonths, isDate } from '../books/dates.ts';
import { loanInterest, splitRepayment } from '../books/ops.ts';
import { getSettings } from '../settings.ts';
import { MEMBER_FIELDS } from './applications.ts';

export const MAX_ROWS = 300;
export type ImportKind = 'members' | 'investments' | 'loans';

/** Columns per kind: [column, required, description]. The header row may use any case or spacing. */
export const COLUMNS: Record<ImportKind, [string, boolean, string][]> = {
	members: [
		['member_no', false, 'Existing member number (left blank: one is assigned, FG-0001…)'],
		['category', true, 'Investor or Cooperator'],
		['surname', true, ''],
		['first_name', true, ''],
		['other_names', false, ''],
		['email', false, ''],
		['phone', false, 'Phone / WhatsApp'],
		['other_phone', false, ''],
		['address', false, ''],
		['bank_name', false, 'Payout bank'],
		['account_number', false, '10 digits'],
		['account_name', false, ''],
		['nok_name', false, 'Next of kin'],
		['nok_relationship', false, ''],
		['nok_phone', false, ''],
		['nok_address', false, ''],
		['joined_on', false, 'Date joined (2024-03-31 or 31/03/2024); blank = the as-of date'],
		['monthly_savings', false, 'Agreed monthly contribution (₦)'],
		['savings_balance', false, 'Savings balance on the as-of date (₦)'],
		['shares_balance', false, 'Shareholding on the as-of date (₦, Cooperators only)']
	],
	investments: [
		['member_no', true, 'Must match a member already in the back office'],
		['principal', true, 'Amount invested (₦)'],
		['start_date', true, 'When the investment started'],
		['tenure_months', true, 'Usually 3, 6 or 12'],
		['rate_percent', false, '% per year; blank = the rate in Settings'],
		['liquidation_preference', false, 'e.g. At maturity']
	],
	loans: [
		['member_no', true, 'Must match a member already in the back office'],
		['principal', true, 'Amount originally lent (₦)'],
		['disbursed_on', true, 'Date the loan was paid out'],
		['tenure_months', true, 'Repayment period in months'],
		['rate_percent', false, 'Flat % per year; blank = the rate in Settings'],
		['amount_repaid', false, 'Total repaid so far, principal and interest (₦)'],
		['purpose', false, '']
	]
};

export const templateCsv = (kind: ImportKind) => COLUMNS[kind].map(([c]) => c).join(',') + '\r\n';

// ---------------------------------------------------------------------------
// Parsing

/** RFC 4180 CSV: quoted fields, embedded commas/quotes/newlines, CRLF or LF, optional BOM. */
export function parseCsv(text: string): string[][] {
	const rows: string[][] = [];
	let row: string[] = [];
	let field = '';
	let quoted = false;
	const s = text.replace(/^﻿/, '');
	for (let i = 0; i < s.length; i++) {
		const c = s[i];
		if (quoted) {
			if (c === '"') {
				if (s[i + 1] === '"') {
					field += '"';
					i++;
				} else quoted = false;
			} else field += c;
		} else if (c === '"') quoted = true;
		else if (c === ',') {
			row.push(field);
			field = '';
		} else if (c === '\n' || c === '\r') {
			if (c === '\r' && s[i + 1] === '\n') i++;
			row.push(field);
			rows.push(row);
			row = [];
			field = '';
		} else field += c;
	}
	if (field || row.length) {
		row.push(field);
		rows.push(row);
	}
	return rows.filter((r) => r.some((f) => f.trim()));
}

const normaliseHeader = (h: string) =>
	h
		.trim()
		.toLowerCase()
		.replace(/[^a-z0-9]+/g, '_')
		.replace(/^_|_$/g, '');

/** 2024-03-31, 31/03/2024, 31-03-2024 or 31.03.2024 → 2024-03-31. */
export function parseDate(v: string): string | null {
	const s = v.trim();
	if (isDate(s)) return s;
	const m = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/.exec(s);
	if (!m) return null;
	const iso = `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`;
	return isDate(iso) ? iso : null;
}

export interface RowResult<T> {
	line: number;
	values: Record<string, string>;
	parsed: T | null;
	errors: string[];
}

function toRecords(kind: ImportKind, text: string) {
	const table = parseCsv(text);
	if (table.length < 2) return { error: 'The file has no data rows under the header row.' as const };
	const headers = table[0].map(normaliseHeader);
	const known = new Set(COLUMNS[kind].map(([c]) => c));
	const missing = COLUMNS[kind].filter(([c, req]) => req && !headers.includes(c)).map(([c]) => c);
	if (missing.length) return { error: `Missing column${missing.length > 1 ? 's' : ''}: ${missing.join(', ')}. Download the template to see the expected columns.` };
	const unknown = headers.filter((h) => h && !known.has(h));
	if (table.length - 1 > MAX_ROWS) return { error: `Too many rows (${table.length - 1}). Import at most ${MAX_ROWS} at a time; split the file.` };
	const records = table.slice(1).map((cells, i) => ({
		line: i + 2,
		values: Object.fromEntries(headers.map((h, j) => [h, (cells[j] ?? '').trim()]))
	}));
	return { records, unknown };
}

const money = (v: string | undefined, label: string, errors: string[]) => {
	if (!v) return 0;
	const n = parseNaira(v);
	if (n === null || n < 0) {
		errors.push(`${label} “${v}” isn’t a valid amount.`);
		return 0;
	}
	return n;
};

const rate = (v: string | undefined, fallback: number, errors: string[]) => {
	if (!v) return fallback;
	const n = Number(v.replace('%', ''));
	if (!Number.isFinite(n) || n < 0 || n > 100) {
		errors.push(`Rate “${v}” must be a percentage between 0 and 100.`);
		return fallback;
	}
	return Math.round(n * 100);
};

// ---------------------------------------------------------------------------
// Validation + statements per kind

export interface ImportPlan {
	kind: ImportKind;
	rows: RowResult<unknown>[];
	valid: number;
	unknownColumns: string[];
	totals: Record<string, number>;
	statements: (db: DB, staffId: number) => D1PreparedStatement[];
	error?: string;
}

async function existingMembers(db: DB, numbers: string[]) {
	if (!numbers.length) return new Map<string, { id: number; category: string; status: string }>();
	const { results } = await db
		.prepare('SELECT id, member_no, category, status FROM members WHERE member_no IN (SELECT value FROM json_each(?))')
		.bind(JSON.stringify(numbers))
		.all<{ id: number; member_no: string; category: string; status: string }>();
	return new Map(results.map((r) => [r.member_no.toUpperCase(), r]));
}

export async function planImport(db: DB, kind: ImportKind, csv: string, asOf: string): Promise<ImportPlan> {
	const base = { kind, rows: [], valid: 0, unknownColumns: [], totals: {}, statements: () => [] };
	const parsed = toRecords(kind, csv);
	if ('error' in parsed) return { ...base, error: parsed.error };
	const { records, unknown } = parsed;
	const settings = await getSettings(db);
	if (kind === 'members') return { ...(await planMembers(db, records, asOf)), unknownColumns: unknown };
	if (kind === 'investments') return { ...(await planInvestments(db, records, asOf, settings.investment_rate_bp)), unknownColumns: unknown };
	return { ...(await planLoans(db, records, asOf, settings.loan_rate_bp)), unknownColumns: unknown };
}

type Rec = { line: number; values: Record<string, string> };

async function planMembers(db: DB, records: Rec[], asOf: string): Promise<Omit<ImportPlan, 'unknownColumns'>> {
	const given = records.map((r) => r.values.member_no?.toUpperCase()).filter(Boolean);
	const taken = await existingMembers(db, given);
	const max = await db.prepare("SELECT MAX(CAST(SUBSTR(member_no, 4) AS INTEGER)) AS n FROM members WHERE member_no LIKE 'FG-%'").first<{ n: number | null }>();
	let next = Math.max(max?.n ?? 0, ...given.map((g) => (/^FG-(\d+)$/.exec(g) ? Number(/^FG-(\d+)$/.exec(g)![1]) : 0)));
	const seen = new Set<string>();
	const totals = { savings: 0, shares: 0 };

	const rows = records.map(({ line, values: v }) => {
		const errors: string[] = [];
		const category = (v.category ?? '').trim().toLowerCase();
		const cat = category.startsWith('coop') ? 'Cooperator' : category.startsWith('inv') ? 'Investor' : null;
		if (!cat) errors.push('Category must be Investor or Cooperator.');
		if (!v.surname) errors.push('Surname is required.');
		if (!v.first_name) errors.push('First name is required.');
		let memberNo = (v.member_no ?? '').toUpperCase();
		if (memberNo) {
			if (!/^[A-Z0-9/-]{1,20}$/.test(memberNo)) errors.push(`Member number “${v.member_no}” may only use letters, digits, / and -.`);
			if (taken.has(memberNo)) errors.push(`Member number ${memberNo} already exists in the back office.`);
			if (seen.has(memberNo)) errors.push(`Member number ${memberNo} appears twice in this file.`);
		}
		if (v.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.email)) errors.push(`Email “${v.email}” doesn’t look right.`);
		const acct = (v.account_number ?? '').replace(/\s/g, '');
		if (acct && !/^\d{10}$/.test(acct)) errors.push('Account number must be 10 digits.');
		const joined = v.joined_on ? parseDate(v.joined_on) : asOf;
		if (!joined) errors.push(`Date joined “${v.joined_on}” isn’t a date (use 2024-03-31 or 31/03/2024).`);
		else if (joined > asOf) errors.push('Date joined is after the as-of date.');
		const savings = money(v.savings_balance, 'Savings balance', errors);
		const shares = money(v.shares_balance, 'Shares balance', errors);
		const monthly = money(v.monthly_savings, 'Monthly savings', errors);
		if (shares && cat === 'Investor') errors.push('Only Cooperators can hold shares.');

		if (!errors.length) {
			if (!memberNo) memberNo = `FG-${String(++next).padStart(4, '0')}`;
			seen.add(memberNo);
			totals.savings += savings;
			totals.shares += shares;
		}
		return {
			line,
			values: v,
			errors,
			parsed: errors.length
				? null
				: {
						member_no: memberNo,
						category: cat!,
						surname: v.surname,
						first_name: v.first_name,
						other_names: v.other_names ?? '',
						email: (v.email ?? '').toLowerCase(),
						phone: v.phone ?? '',
						other_phone: v.other_phone ?? '',
						address: v.address ?? '',
						bank_name: v.bank_name ?? '',
						account_number: acct,
						account_name: v.account_name ?? '',
						nok_name: v.nok_name ?? '',
						nok_relationship: v.nok_relationship ?? '',
						nok_phone: v.nok_phone ?? '',
						nok_address: v.nok_address ?? '',
						nok_email: '',
						monthly_savings: monthly,
						joined_on: joined!,
						notes: 'Imported',
						savings,
						shares
					}
		};
	});

	return {
		kind: 'members',
		rows,
		valid: rows.filter((r) => r.parsed).length,
		totals,
		statements: (db, staffId) =>
			rows.flatMap((r) => {
				const m = r.parsed;
				if (!m) return [];
				const insert = db
					.prepare(`INSERT INTO members (member_no, ${MEMBER_FIELDS.join(', ')}) VALUES (?, ${MEMBER_FIELDS.map(() => '?').join(', ')})`)
					.bind(m.member_no, ...MEMBER_FIELDS.map((k) => m[k]));
				if (!m.savings && !m.shares) return [insert];
				const lines = [
					{ account: ACC.OPENING, debit: m.savings + m.shares },
					...(m.savings ? [{ account: ACC.SAVINGS, credit: m.savings, memberNo: m.member_no }] : []),
					...(m.shares ? [{ account: ACC.SHARES, credit: m.shares, memberNo: m.member_no }] : [])
				];
				const { statements } = entryStatements(db, { date: asOf, type: 'opening_balance', memo: 'Opening savings and shares (import)', memberNo: m.member_no, createdBy: staffId, lines });
				return [insert, ...statements];
			})
	};
}

async function memberRef(db: DB, records: Rec[]) {
	return existingMembers(db, records.map((r) => (r.values.member_no ?? '').toUpperCase()).filter(Boolean));
}

async function planInvestments(db: DB, records: Rec[], asOf: string, defaultRate: number): Promise<Omit<ImportPlan, 'unknownColumns'>> {
	const members = await memberRef(db, records);
	const totals = { principal: 0 };
	const rows = records.map(({ line, values: v }) => {
		const errors: string[] = [];
		const member = members.get((v.member_no ?? '').toUpperCase());
		if (!member) errors.push(`No member numbered “${v.member_no}”. Import members first.`);
		const principal = money(v.principal, 'Principal', errors);
		if (!principal) errors.push('Principal is required.');
		const start = parseDate(v.start_date ?? '');
		if (!start) errors.push(`Start date “${v.start_date}” isn’t a date.`);
		else if (start > asOf) errors.push('Start date is after the as-of date.');
		const tenure = Number(v.tenure_months);
		if (!Number.isInteger(tenure) || tenure < 1 || tenure > 60) errors.push('Tenure must be a whole number of months (1–60).');
		const rateBp = rate(v.rate_percent, defaultRate, errors);
		if (!errors.length) totals.principal += principal;
		return {
			line,
			values: v,
			errors,
			parsed: errors.length ? null : { memberId: member!.id, principal, start: start!, tenure, rateBp, preference: v.liquidation_preference || 'At maturity' }
		};
	});
	return {
		kind: 'investments',
		rows,
		valid: rows.filter((r) => r.parsed).length,
		totals,
		statements: (db, staffId) =>
			rows.flatMap((r) => {
				const i = r.parsed;
				if (!i) return [];
				const invUid = newUid();
				const { statements } = entryStatements(db, {
					date: asOf,
					type: 'opening_balance',
					memo: `Existing ${i.tenure}-month investment from ${i.start} at ${i.rateBp / 100}% (import)`,
					memberId: i.memberId,
					createdBy: staffId,
					lines: [
						{ account: ACC.OPENING, debit: i.principal },
						{ account: ACC.INVESTMENTS, credit: i.principal, memberId: i.memberId, investmentUid: invUid }
					]
				});
				return [
					db
						.prepare('INSERT INTO investments (uid, member_id, principal, rate_bp, tenure_months, start_date, maturity_date, liquidation_preference) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
						.bind(invUid, i.memberId, i.principal, i.rateBp, i.tenure, i.start, addMonths(i.start, i.tenure), i.preference.slice(0, 60)),
					...statements
				];
			})
	};
}

async function planLoans(db: DB, records: Rec[], asOf: string, defaultRate: number): Promise<Omit<ImportPlan, 'unknownColumns'>> {
	const members = await memberRef(db, records);
	const totals = { principal: 0, outstanding: 0 };
	const rows = records.map(({ line, values: v }) => {
		const errors: string[] = [];
		const member = members.get((v.member_no ?? '').toUpperCase());
		if (!member) errors.push(`No member numbered “${v.member_no}”. Import members first.`);
		const principal = money(v.principal, 'Principal', errors);
		if (!principal) errors.push('Principal is required.');
		const disbursed = parseDate(v.disbursed_on ?? '');
		if (!disbursed) errors.push(`Disbursement date “${v.disbursed_on}” isn’t a date.`);
		else if (disbursed > asOf) errors.push('Disbursement date is after the as-of date.');
		const tenure = Number(v.tenure_months);
		if (!Number.isInteger(tenure) || tenure < 1 || tenure > 60) errors.push('Tenure must be a whole number of months (1–60).');
		const rateBp = rate(v.rate_percent, defaultRate, errors);
		const repaid = money(v.amount_repaid, 'Amount repaid', errors);
		let split = { principal: 0, interest: 0 };
		const interest = principal && Number.isInteger(tenure) ? loanInterest(principal, rateBp, tenure) : 0;
		if (!errors.length) {
			if (repaid >= principal + interest) errors.push('This loan is already fully repaid; there’s nothing to import.');
			else split = splitRepayment(repaid, principal, interest);
		}
		if (!errors.length) {
			totals.principal += principal;
			totals.outstanding += principal - split.principal;
		}
		return {
			line,
			values: v,
			errors,
			parsed: errors.length
				? null
				: { memberId: member!.id, principal, disbursed: disbursed!, tenure, rateBp, interest, principalPaid: split.principal, interestPaid: split.interest, purpose: v.purpose ?? '' }
		};
	});
	return {
		kind: 'loans',
		rows,
		valid: rows.filter((r) => r.parsed).length,
		totals,
		statements: (db, staffId) =>
			rows.flatMap((r) => {
				const l = r.parsed;
				if (!l) return [];
				const loanUid = newUid();
				const outstanding = l.principal - l.principalPaid;
				const { statements } = entryStatements(db, {
					date: asOf,
					type: 'opening_balance',
					memo: `Existing loan from ${l.disbursed}: principal still owed (import)`,
					memberId: l.memberId,
					createdBy: staffId,
					lines: [
						{ account: ACC.LOANS, debit: outstanding, memberId: l.memberId, loanUid },
						{ account: ACC.OPENING, credit: outstanding }
					]
				});
				return [
					db
						.prepare('INSERT INTO loans (uid, member_id, principal, rate_bp, tenure_months, total_interest, disbursed_on, purpose, opening_interest_paid) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)')
						.bind(loanUid, l.memberId, l.principal, l.rateBp, l.tenure, l.interest, l.disbursed, l.purpose.slice(0, 200), l.interestPaid),
					...statements
				];
			})
	};
}

/** Opening cash and bank balances: Dr each cash/bank account, Cr Opening balances. */
export function openingCashStatements(db: DB, amounts: { account: string; amount: number }[], asOf: string, staffId: number) {
	const lines = amounts.filter((a) => a.amount > 0);
	const total = lines.reduce((s, a) => s + a.amount, 0);
	return entryStatements(db, {
		date: asOf,
		type: 'opening_balance',
		memo: 'Opening cash and bank balances',
		createdBy: staffId,
		lines: [...lines.map((a) => ({ account: a.account, debit: a.amount })), { account: ACC.OPENING, credit: total }]
	});
}

