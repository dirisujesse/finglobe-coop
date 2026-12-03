/**
 * Membership applications in the back office. The public form writes each application to
 * Firestore (intake) and copies it here; approving one creates the member record.
 */
import type { DB } from '../db/index.ts';
import { listDocuments, patchDocument } from '../firebase.ts';
import { BooksError } from '../books/ledger.ts';
import { MIN_MONTHLY_SAVINGS } from '#lib/registration.ts';

/** The application document as stored (see toDocument in registrations.ts). */
export interface ApplicationDoc {
	ref: string;
	status?: string;
	createdAt: string;
	category: 'Investor' | 'Cooperator';
	applicant: {
		fullName: string;
		surname: string;
		firstName: string;
		otherNames: string;
		address: string;
		email: string;
		whatsapp: string;
		otherPhone: string;
		preferredChannel: string;
	};
	financial: { sourcesOfFunds: string[]; otherSource: string; bank: { name: string; accountNumber: string; accountName: string } };
	plans: {
		investment: { amount: number | null; commencementDate: string | null; tenure: string; liquidation: string } | null;
		savings: { monthlyAmount: number | null; commencementDate: string | null; tenure: string; liquidation: string } | null;
		shareholding: { amount: number | null; commencementDate: string | null } | null;
	};
	nextOfKin: { name: string; relationship: string; address: string; phone: string; email: string; sameAddressAsApplicant?: boolean };
	declaration: { statements: string[]; accepted: boolean; signature: string; signedAt: string };
	passportPhoto: { path?: string; contentType?: string; stored?: boolean; reason?: string } | null;
}

/** JSON round-trip turns Date objects into ISO strings, matching what Firestore gives back. */
const plain = <T>(v: T) => JSON.parse(JSON.stringify(v));

export async function recordApplication(db: DB, document: unknown, photoPath: string | null) {
	const d = plain(document) as ApplicationDoc;
	await db
		.prepare(
			`INSERT INTO applications (ref, created_at, status, category, full_name, email, phone, data, photo_path)
			 VALUES (?, ?, 'pending', ?, ?, ?, ?, ?, ?) ON CONFLICT (ref) DO NOTHING`
		)
		.bind(d.ref, d.createdAt, d.category, d.applicant.fullName, d.applicant.email, d.applicant.whatsapp, JSON.stringify(d), photoPath)
		.run();
}

/** Copies applications that exist in Firestore but not yet in the back office. Returns how many were added. */
export async function importFromFirestore(db: DB) {
	const docs = await listDocuments('registrations');
	let added = 0;
	for (const { id, data } of docs) {
		const d = { ...(data as unknown as ApplicationDoc), ref: (data.ref as string) || id };
		if (!d.applicant || !d.category) continue;
		const status = ['approved', 'rejected'].includes(String(d.status)) ? String(d.status) : 'pending';
		const res = await db
			.prepare(
				`INSERT INTO applications (ref, created_at, status, category, full_name, email, phone, data, photo_path)
				 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT (ref) DO NOTHING`
			)
			.bind(d.ref, d.createdAt ?? new Date().toISOString(), status, d.category, d.applicant.fullName, d.applicant.email, d.applicant.whatsapp, JSON.stringify(d), d.passportPhoto?.path ?? null)
			.run();
		added += res.meta.changes ?? 0;
	}
	return { added, total: docs.length };
}

export async function getApplication(db: DB, ref: string) {
	const row = await db
		.prepare('SELECT a.*, s.email AS reviewed_by_email FROM applications a LEFT JOIN staff s ON s.id = a.reviewed_by WHERE a.ref = ?')
		.bind(ref)
		.first<{ ref: string; created_at: string; status: string; category: string; full_name: string; email: string; phone: string; data: string; photo_path: string | null; reviewed_by_email: string | null; reviewed_at: string | null; review_note: string | null; member_id: number | null }>();
	return row ? { ...row, doc: JSON.parse(row.data) as ApplicationDoc } : null;
}

async function nextMemberNo(db: DB) {
	const r = await db.prepare("SELECT MAX(CAST(SUBSTR(member_no, 4) AS INTEGER)) AS n FROM members WHERE member_no LIKE 'FG-%'").first<{ n: number | null }>();
	return `FG-${String((r?.n ?? 0) + 1).padStart(4, '0')}`;
}

export interface MemberInput {
	category: 'Investor' | 'Cooperator';
	surname: string;
	first_name: string;
	other_names: string;
	email: string;
	phone: string;
	other_phone: string;
	address: string;
	bank_name: string;
	account_number: string;
	account_name: string;
	nok_name: string;
	nok_relationship: string;
	nok_phone: string;
	nok_address: string;
	nok_email: string;
	monthly_savings: number;
	joined_on: string;
	notes: string;
	application_ref?: string | null;
}

export const MEMBER_FIELDS = [
	'category', 'surname', 'first_name', 'other_names', 'email', 'phone', 'other_phone', 'address',
	'bank_name', 'account_number', 'account_name', 'nok_name', 'nok_relationship', 'nok_phone',
	'nok_address', 'nok_email', 'monthly_savings', 'joined_on', 'notes'
] as const;

export async function createMember(db: DB, m: MemberInput) {
	// Retry if two people add members at the same moment and collide on the number.
	for (let attempt = 0; attempt < 3; attempt++) {
		const memberNo = await nextMemberNo(db);
		try {
			const res = await db
				.prepare(
					`INSERT INTO members (member_no, ${MEMBER_FIELDS.join(', ')}, application_ref)
					 VALUES (?, ${MEMBER_FIELDS.map(() => '?').join(', ')}, ?) RETURNING id`
				)
				.bind(memberNo, ...MEMBER_FIELDS.map((k) => m[k]), m.application_ref ?? null)
				.first<{ id: number }>();
			return { id: res!.id, memberNo };
		} catch (err) {
			if (!String(err).includes('UNIQUE')) throw err;
		}
	}
	throw new BooksError('Could not allocate a member number. Please try again.');
}

export function memberFromApplication(d: ApplicationDoc, joinedOn: string): MemberInput {
	const a = d.applicant;
	return {
		category: d.category,
		surname: a.surname,
		first_name: a.firstName,
		other_names: a.otherNames ?? '',
		email: a.email,
		phone: a.whatsapp,
		other_phone: a.otherPhone ?? '',
		address: a.address,
		bank_name: d.financial?.bank?.name ?? '',
		account_number: d.financial?.bank?.accountNumber ?? '',
		account_name: d.financial?.bank?.accountName ?? '',
		nok_name: d.nextOfKin?.name ?? '',
		nok_relationship: d.nextOfKin?.relationship ?? '',
		nok_phone: d.nextOfKin?.phone ?? '',
		nok_address: d.nextOfKin?.address ?? '',
		nok_email: d.nextOfKin?.email ?? '',
		monthly_savings: Math.max(0, Math.round((d.plans?.savings?.monthlyAmount ?? 0) * 100)) || (d.category === 'Cooperator' ? MIN_MONTHLY_SAVINGS * 100 : 0),
		joined_on: joinedOn,
		notes: '',
		application_ref: d.ref
	};
}

/** Creates the member and marks the application approved. Firestore is updated best-effort. */
export async function approveApplication(db: DB, ref: string, staffId: number, joinedOn: string, note: string) {
	const app = await getApplication(db, ref);
	if (!app) throw new BooksError('Application not found.');
	if (app.status !== 'pending') throw new BooksError(`This application was already ${app.status}.`);
	const member = await createMember(db, memberFromApplication(app.doc, joinedOn));
	await db
		.prepare("UPDATE applications SET status = 'approved', reviewed_by = ?, reviewed_at = ?, review_note = ?, member_id = ? WHERE ref = ?")
		.bind(staffId, new Date().toISOString(), note, member.id, ref)
		.run();
	await syncStatus(ref, 'approved', member.memberNo);
	return member;
}

export async function rejectApplication(db: DB, ref: string, staffId: number, note: string) {
	const app = await getApplication(db, ref);
	if (!app) throw new BooksError('Application not found.');
	if (app.status !== 'pending') throw new BooksError(`This application was already ${app.status}.`);
	await db
		.prepare("UPDATE applications SET status = 'rejected', reviewed_by = ?, reviewed_at = ?, review_note = ? WHERE ref = ?")
		.bind(staffId, new Date().toISOString(), note, ref)
		.run();
	await syncStatus(ref, 'rejected');
}

/** Mirrors the review outcome to Firestore so both copies agree. Failure is logged, not fatal. */
async function syncStatus(ref: string, status: string, memberNo?: string) {
	try {
		await patchDocument('registrations', ref, { status, reviewedAt: new Date(), ...(memberNo ? { memberNo } : {}) });
	} catch (err) {
		console.warn(`[applications] could not update ${ref} in Firestore:`, err instanceof Error ? err.message : err);
	}
}
