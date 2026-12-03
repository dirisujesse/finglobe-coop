import {
	BANKS,
	CATEGORIES,
	CHANNELS,
	DECLARATIONS,
	INVESTMENT_TENURES,
	LIQUIDATION_OPTIONS,
	NOK_RELATIONSHIPS,
	MAX_AMOUNT,
	SAVINGS_TENURES,
	SOURCES,
	blankForm,
	fullName,
	type RegistrationForm
} from '@finglobe/shared/registration.ts';
import { DocumentExistsError, createDocument, isStorageConfigured, uploadFile } from '@finglobe/shared/server/firebase.ts';

const COLLECTION = 'registrations';
export const MAX_PHOTO_BYTES = 5 * 1024 * 1024;
const PHOTO_TYPES: Record<string, string> = {
	'image/jpeg': 'jpg',
	'image/png': 'png',
	'image/webp': 'webp'
};

// ---------------------------------------------------------------------------
// Input sanitising. The browser sends the whole form as JSON; nothing from it is trusted.

const str = (v: unknown, max = 200) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
const oneOf = <T extends string>(v: unknown, options: readonly T[], fallback: T | '' = '') =>
	(options as readonly unknown[]).includes(v) ? (v as T) : fallback;
const digits = (v: unknown, max = 12) => str(v, 40).replace(/\D/g, '').slice(0, max);
const isoDate = (v: unknown) => (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : '');

/** Builds a clean RegistrationForm from untrusted JSON, keeping only known fields and allowed values. */
export function parseForm(raw: unknown): RegistrationForm | null {
	if (!raw || typeof raw !== 'object') return null;
	const r = raw as Record<string, unknown>;
	const defaults = blankForm();
	const cat = oneOf(r.cat, CATEGORIES);

	return {
		cat,
		surname: str(r.surname, 100),
		firstName: str(r.firstName, 100),
		otherNames: str(r.otherNames, 150),
		address: str(r.address, 300),
		email: str(r.email, 254).toLowerCase(),
		whatsapp: str(r.whatsapp, 30),
		otherPhone: str(r.otherPhone, 100),
		channel: oneOf(r.channel, CHANNELS, defaults.channel) as RegistrationForm['channel'],
		sources: Array.isArray(r.sources)
			? [...new Set(r.sources.filter((s): s is string => SOURCES.includes(s as never)))]
			: [],
		otherSource: str(r.otherSource, 200),
		bank: oneOf(r.bank, BANKS),
		acctNo: digits(r.acctNo, 10),
		acctName: str(r.acctName, 150),
		inv: r.inv === true,
		invAmt: digits(r.invAmt),
		invDate: isoDate(r.invDate),
		invTenure: oneOf(r.invTenure, INVESTMENT_TENURES, '12 months'),
		invLiq: oneOf(r.invLiq, LIQUIDATION_OPTIONS, 'At maturity'),
		sav: r.sav === true,
		savAmt: digits(r.savAmt),
		savDate: isoDate(r.savDate),
		savTenure: oneOf(r.savTenure, SAVINGS_TENURES, '12 months'),
		savLiq: oneOf(r.savLiq, LIQUIDATION_OPTIONS, 'At maturity'),
		// Only Cooperators may hold shares.
		sh: cat === 'Cooperator' && r.sh === true,
		shAmt: digits(r.shAmt),
		shDate: isoDate(r.shDate),
		nokName: str(r.nokName, 150),
		nokRel: oneOf(r.nokRel, NOK_RELATIONSHIPS),
		nokSameAddress: r.nokSameAddress === true,
		nokAddress: r.nokSameAddress === true ? str(r.address, 300) : str(r.nokAddress, 300),
		nokPhone: str(r.nokPhone, 100),
		nokEmail: str(r.nokEmail, 254).toLowerCase(),
		signature: str(r.signature, 200),
		decl: DECLARATIONS.map((_, i) => Array.isArray(r.decl) && r.decl[i] === true)
	};
}

export function amountsInRange(f: RegistrationForm) {
	return [f.invAmt, f.savAmt, f.shAmt].every((a) => !a || Number(a) <= MAX_AMOUNT);
}

/** Returns an error message for an unacceptable photo, or null if it is fine. */
export function checkPhoto(photo: File): string | null {
	if (!PHOTO_TYPES[photo.type]) return 'Passport photograph must be a JPEG, PNG or WebP image.';
	if (photo.size > MAX_PHOTO_BYTES) return 'Passport photograph must be 5 MB or smaller.';
	return null;
}

// ---------------------------------------------------------------------------
// Persistence

/** Unambiguous characters (no 0/O, 1/I/L) so references are easy to read out over the phone. */
const REF_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';

function newReference(now = new Date()) {
	const bytes = crypto.getRandomValues(new Uint8Array(6));
	const code = Array.from(bytes, (b) => REF_ALPHABET[b % REF_ALPHABET.length]).join('');
	return `FG-${now.getFullYear()}-${code}`;
}

const amount = (v: string) => (v ? Number(v) : null);

export function toDocument(ref: string, f: RegistrationForm, photo: Record<string, unknown> | null) {
	const now = new Date();
	return {
		ref,
		status: 'pending',
		createdAt: now,
		category: f.cat,
		applicant: {
			fullName: fullName(f),
			surname: f.surname,
			firstName: f.firstName,
			otherNames: f.otherNames,
			address: f.address,
			email: f.email,
			whatsapp: f.whatsapp,
			otherPhone: f.otherPhone,
			preferredChannel: f.channel
		},
		financial: {
			sourcesOfFunds: f.sources,
			otherSource: f.otherSource,
			bank: { name: f.bank, accountNumber: f.acctNo, accountName: f.acctName }
		},
		plans: {
			investment: f.inv
				? {
						amount: amount(f.invAmt),
						commencementDate: f.invDate || null,
						tenure: f.invTenure,
						liquidation: f.invLiq
					}
				: null,
			savings: f.sav
				? {
						monthlyAmount: amount(f.savAmt),
						commencementDate: f.savDate || null,
						tenure: f.savTenure,
						liquidation: f.savLiq
					}
				: null,
			shareholding: f.sh
				? { amount: amount(f.shAmt), commencementDate: f.shDate || null }
				: null
		},
		nextOfKin: {
			name: f.nokName,
			relationship: f.nokRel,
			address: f.nokAddress,
			sameAddressAsApplicant: f.nokSameAddress,
			phone: f.nokPhone,
			email: f.nokEmail
		},
		declaration: {
			statements: [...DECLARATIONS],
			accepted: true,
			signature: f.signature,
			signedAt: now
		},
		passportPhoto: photo
	};
}

/**
 * Stores a validated application and returns its reference number.
 * The reference doubles as the Firestore document ID, so it is unique by construction.
 */
export interface SavedRegistration {
	ref: string;
	/** The stored document (same shape in Firestore and in the back office). */
	document: ReturnType<typeof toDocument>;
	photoPath: string | null;
}

export async function saveRegistration(f: RegistrationForm, photo: File | null): Promise<SavedRegistration> {
	for (let attempt = 0; attempt < 3; attempt++) {
		const ref = newReference();

		let photoInfo: Record<string, unknown> | null = null;
		let photoPath: string | null = null;
		if (photo) {
			if (isStorageConfigured()) {
				const path = `${COLLECTION}/${ref}/passport.${PHOTO_TYPES[photo.type]}`;
				try {
					const uri = await uploadFile(path, await photo.arrayBuffer(), photo.type);
					photoInfo = { uri, path, contentType: photo.type, size: photo.size };
					photoPath = path;
				} catch (err) {
					// A photo problem must not lose the application; staff can collect the photo later.
					console.error(`[registrations] ${ref}: passport photo upload failed`, err);
					photoInfo = { stored: false, reason: 'upload-failed' };
				}
			} else {
				// Keep the application; note that a photo was supplied but could not be stored.
				console.warn(`[registrations] ${ref}: photo received but FIREBASE_STORAGE_BUCKET is not set`);
				photoInfo = { stored: false, reason: 'storage-not-configured' };
			}
		}

		const document = toDocument(ref, f, photoInfo);
		try {
			await createDocument(COLLECTION, ref, document);
			return { ref, document, photoPath };
		} catch (err) {
			// Practically never happens (31^6 codes per year), but retry with a fresh reference.
			if (err instanceof DocumentExistsError) continue;
			throw err;
		}
	}
	throw new Error('Could not allocate a unique reference number');
}
