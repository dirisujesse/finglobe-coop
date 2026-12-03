/**
 * Unfinished applications, kept in IndexedDB on this device only (never sent to the server).
 * Several drafts can exist, e.g. a parent applying for more than one child or ward.
 * Drafts include the passport photo, and are deleted once the application is submitted.
 *
 * Browser-only: import this module dynamically from `onMount` so it never runs during SSR.
 */
import { Dexie, type EntityTable } from 'dexie';
import { LAST_STEP, blankForm, type RegistrationForm } from '@finglobe/shared/registration.ts';

export interface Draft {
	id: number;
	step: number;
	form: RegistrationForm;
	photo?: Blob;
	createdAt: number;
	updatedAt: number;
}

/** Drafts untouched for this long are deleted, so personal and bank details don't linger. */
const MAX_AGE_MS = 30 * 24 * 60 * 60 * 1000;
/** Key used by the first version of the form, which kept a single draft in localStorage. */
const LEGACY_KEY = 'fg-reg';

const db = new Dexie('finglobe') as Dexie & { drafts: EntityTable<Draft, 'id'> };
db.version(1).stores({ drafts: '++id, updatedAt' });

/** Normalises a stored draft in case the form shape has changed since it was saved. */
function revive(d: Draft): Draft {
	return {
		...d,
		form: { ...blankForm(), ...d.form },
		step: Math.min(Math.max(Number(d.step) || 0, 0), LAST_STEP)
	};
}

async function migrateLegacy() {
	try {
		const raw = localStorage.getItem(LEGACY_KEY);
		if (!raw) return;
		localStorage.removeItem(LEGACY_KEY);
		const saved = JSON.parse(raw);
		if (saved?.f && !saved.receipt) {
			const now = Date.now();
			await db.drafts.add({ step: saved.step ?? 0, form: saved.f, createdAt: now, updatedAt: now } as Draft);
		}
	} catch {
		// Nothing worth keeping.
	}
}

/** Unfinished drafts, most recently edited first. Expired drafts are removed on the way. */
export async function listDrafts(): Promise<Draft[]> {
	await migrateLegacy();
	await db.drafts.where('updatedAt').below(Date.now() - MAX_AGE_MS).delete();
	const drafts = await db.drafts.orderBy('updatedAt').reverse().toArray();
	return drafts.map(revive);
}

/** Creates the draft when `id` is null; returns the draft's id. */
export async function saveDraft(
	id: number | null,
	data: { step: number; form: RegistrationForm; photo: Blob | null }
): Promise<number> {
	const now = Date.now();
	// Dexie stores structured clones; strip Svelte's reactive proxies first.
	const form = JSON.parse(JSON.stringify(data.form)) as RegistrationForm;
	const record = { step: data.step, form, photo: data.photo ?? undefined, updatedAt: now };
	if (id !== null && (await db.drafts.update(id, record))) return id;
	return db.drafts.add({ ...record, createdAt: now } as Draft);
}

export const deleteDraft = (id: number) => db.drafts.delete(id);

export async function countDrafts(): Promise<number> {
	await migrateLegacy();
	return db.drafts.where('updatedAt').aboveOrEqual(Date.now() - MAX_AGE_MS).count();
}
