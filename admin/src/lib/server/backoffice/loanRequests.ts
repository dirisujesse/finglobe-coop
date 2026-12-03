/**
 * Loan requests: an officer records what the member asked for; an administrator (not the same
 * person, where there is another administrator) approves or declines it; then it is paid out.
 */
import type { DB } from '../db/index.ts';
import { BooksError } from '../books/ledger.ts';
import { disburseLoan, loanCapacity, loanInterest } from '../books/ops.ts';
import type { StaffSession } from '../auth/session.ts';

export interface LoanRequestRow {
	id: number;
	member_id: number;
	member_no: string;
	first_name: string;
	surname: string;
	email: string;
	category: string;
	member_status: string;
	amount: number;
	tenure_months: number;
	rate_bp: number;
	purpose: string;
	status: 'pending' | 'approved' | 'rejected' | 'disbursed' | 'cancelled';
	requested_by: number;
	requested_by_email: string;
	requested_at: string;
	decided_by: number | null;
	decided_by_email: string | null;
	decided_at: string | null;
	decision_note: string;
	loan_id: number | null;
}

const SELECT = `SELECT r.*, m.member_no, m.first_name, m.surname, m.email, m.category, m.status AS member_status,
	rs.email AS requested_by_email, ds.email AS decided_by_email
	FROM loan_requests r JOIN members m ON m.id = r.member_id JOIN staff rs ON rs.id = r.requested_by LEFT JOIN staff ds ON ds.id = r.decided_by`;

export async function listRequests(db: DB, statuses: string[]) {
	const { results } = await db
		.prepare(`${SELECT} WHERE r.status IN (SELECT value FROM json_each(?)) ORDER BY r.requested_at DESC LIMIT 200`)
		.bind(JSON.stringify(statuses))
		.all<LoanRequestRow>();
	return results;
}

export const getRequest = (db: DB, id: number) => db.prepare(`${SELECT} WHERE r.id = ?`).bind(id).first<LoanRequestRow>();

export async function requestCounts(db: DB) {
	const r = await db
		.prepare("SELECT SUM(status = 'pending') AS pending, SUM(status = 'approved') AS approved FROM loan_requests")
		.first<{ pending: number | null; approved: number | null }>();
	return { pending: r?.pending ?? 0, approved: r?.approved ?? 0 };
}

export async function createRequest(db: DB, o: { memberId: number; amount: number; tenureMonths: number; rateBp: number; purpose: string; staffId: number }) {
	if (!Number.isSafeInteger(o.amount) || o.amount <= 0) throw new BooksError('Enter an amount greater than zero.');
	if (!Number.isInteger(o.tenureMonths) || o.tenureMonths < 1 || o.tenureMonths > 60) throw new BooksError('Tenure must be between 1 and 60 months.');
	const m = await db.prepare('SELECT status FROM members WHERE id = ?').bind(o.memberId).first<{ status: string }>();
	if (!m) throw new BooksError('Member not found.');
	if (m.status !== 'active') throw new BooksError(`This member is ${m.status}.`);
	const open = await db.prepare("SELECT id FROM loan_requests WHERE member_id = ? AND status IN ('pending', 'approved')").bind(o.memberId).first<{ id: number }>();
	if (open) throw new BooksError(`This member already has an open loan request (#${open.id}). Decide or cancel it first.`);
	const r = await db
		.prepare('INSERT INTO loan_requests (member_id, amount, tenure_months, rate_bp, purpose, requested_by) VALUES (?, ?, ?, ?, ?, ?) RETURNING id')
		.bind(o.memberId, o.amount, o.tenureMonths, o.rateBp, o.purpose.slice(0, 200), o.staffId)
		.first<{ id: number }>();
	return r!.id;
}

/** Whether this staff member may approve or decline the request (four-eyes rule). */
export async function canDecide(db: DB, req: LoanRequestRow, staff: StaffSession) {
	if (staff.role !== 'admin') return { ok: false, why: 'Only an administrator can approve or decline loan requests.' };
	if (req.requested_by !== staff.staffId) return { ok: true, why: '' };
	const other = await db
		.prepare("SELECT COUNT(*) AS n FROM staff WHERE role = 'admin' AND active = 1 AND id <> ?")
		.bind(staff.staffId)
		.first<{ n: number }>();
	return other?.n
		? { ok: false, why: 'You recorded this request, so another administrator must approve or decline it.' }
		: { ok: true, why: 'You recorded this request yourself; that is allowed only because there is no other administrator.' };
}

export async function decide(db: DB, id: number, staff: StaffSession, approve: boolean, note: string) {
	const req = await getRequest(db, id);
	if (!req) throw new BooksError('Loan request not found.');
	if (req.status !== 'pending') throw new BooksError(`This request is already ${req.status}.`);
	const allowed = await canDecide(db, req, staff);
	if (!allowed.ok) throw new BooksError(allowed.why);
	if (!approve && !note.trim()) throw new BooksError('Give a reason for declining; it is kept on record.');
	const res = await db
		.prepare("UPDATE loan_requests SET status = ?, decided_by = ?, decided_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), decision_note = ? WHERE id = ? AND status = 'pending'")
		.bind(approve ? 'approved' : 'rejected', staff.staffId, note.slice(0, 500), id)
		.run();
	if (!res.meta.changes) throw new BooksError('This request was just changed by someone else. Reload the page.');
	return req;
}

export async function cancelRequest(db: DB, id: number, note: string, staffId: number) {
	const res = await db
		.prepare("UPDATE loan_requests SET status = 'cancelled', decided_by = ?, decided_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), decision_note = ? WHERE id = ? AND status IN ('pending', 'approved')")
		.bind(staffId, note.slice(0, 500), id)
		.run();
	if (!res.meta.changes) throw new BooksError('Only pending or approved requests can be cancelled.');
}

export async function payOut(db: DB, id: number, o: { via: string; date: string; reference: string; staffId: number }) {
	const req = await getRequest(db, id);
	if (!req) throw new BooksError('Loan request not found.');
	if (req.status !== 'approved') throw new BooksError(req.status === 'pending' ? 'This request hasn’t been approved yet.' : `This request is ${req.status}.`);
	return disburseLoan(db, {
		memberId: req.member_id,
		amount: req.amount,
		tenureMonths: req.tenure_months,
		rateBp: req.rate_bp,
		purpose: req.purpose,
		via: o.via,
		date: o.date,
		reference: o.reference || `Loan request #${id}`,
		staffId: o.staffId,
		requestId: id
	});
}

/** Figures an approver needs: repayments, capacity, and how the member keeps up their savings. */
export async function assess(db: DB, req: LoanRequestRow) {
	const capacity = await loanCapacity(db, req.member_id);
	const interest = loanInterest(req.amount, req.rate_bp, req.tenure_months);
	const { results: loans } = await db
		.prepare("SELECT id, principal, disbursed_on, status FROM loans WHERE member_id = ? ORDER BY disbursed_on DESC LIMIT 10")
		.bind(req.member_id)
		.all<{ id: number; principal: number; disbursed_on: string; status: string }>();
	return {
		capacity,
		interest,
		total: req.amount + interest,
		instalment: Math.ceil((req.amount + interest) / req.tenure_months),
		withinLimit: req.amount <= capacity.available,
		loans
	};
}
