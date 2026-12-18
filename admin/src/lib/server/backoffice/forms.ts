import { fail, type RequestEvent } from '@sveltejs/kit';
import { parseNaira } from '@finglobe/shared/money.ts';
import { BooksError } from '../books/ledger.ts';
import { isDate } from '../books/dates.ts';
import { getDb, today, type DB } from '../db/index.ts';
import { audit } from '../auth/audit.ts';
import { requireRole } from '../auth/guard.ts';
import type { Role, StaffSession } from '../auth/session.ts';

/** A problem with the user's input, shown back to them on the form. */
export class InputError extends Error {}

export class Form {
	constructor(private fd: FormData) {}
	str(key: string, max = 200) {
		return String(this.fd.get(key) ?? '').trim().slice(0, max);
	}
	required(key: string, label: string, max = 200) {
		const v = this.str(key, max);
		if (!v) throw new InputError(`${label} is required.`);
		return v;
	}
	money(key: string, label: string) {
		const v = parseNaira(this.str(key, 40));
		if (v === null || v <= 0) throw new InputError(`Enter a valid ${label.toLowerCase()} in naira, e.g. 25000 or 25,000.50.`);
		return v;
	}
	/** Optional money; empty → 0. */
	moneyOrZero(key: string, label: string) {
		const s = this.str(key, 40);
		if (!s) return 0;
		const v = parseNaira(s);
		if (v === null) throw new InputError(`Enter a valid ${label.toLowerCase()} in naira.`);
		return v;
	}
	int(key: string, label: string) {
		const n = Number(this.str(key, 20));
		if (!Number.isInteger(n)) throw new InputError(`${label} must be a whole number.`);
		return n;
	}
	/** Percentage like "10" or "12.5" → basis points. */
	percentBp(key: string, label: string) {
		const s = this.str(key, 10);
		const n = Number(s);
		if (!s || !Number.isFinite(n) || n < 0 || n > 100) throw new InputError(`${label} must be a percentage between 0 and 100.`);
		return Math.round(n * 100);
	}
	date(key: string, label = 'Date') {
		const v = this.str(key, 10) || today();
		if (!isDate(v)) throw new InputError(`${label} is not a valid date.`);
		if (v > today()) throw new InputError(`${label} can’t be in the future.`);
		return v;
	}
	/** All values of a repeated field (e.g. journal lines). */
	all(key: string, max = 200) {
		return this.fd.getAll(key).map((v) => String(v).trim().slice(0, max));
	}
	/** Uploaded files (empty file inputs left out). */
	files(key: string) {
		return this.fd.getAll(key).filter((v) => typeof v !== 'string');
	}
	bool(key: string) {
		const v = this.fd.get(key);
		return v === 'on' || v === '1' || v === 'true';
	}
}

type Ctx = RequestEvent & { db: DB; staff: StaffSession; form: Form };

/**
 * Runs a back-office form action: checks the role, parses the form, turns rule violations into
 * a friendly 400 response, and records the action in the audit log when it succeeds.
 */
export async function action<T extends Record<string, unknown> | void>(
	event: RequestEvent,
	role: Role,
	name: string,
	fn: (ctx: Ctx) => Promise<T>,
	auditTarget?: (result: T, ctx: Ctx) => string
) {
	const staff = requireRole(event.locals, role);
	const db = await getDb();
	const form = new Form(await event.request.formData());
	const ctx = { ...event, db, staff, form } as Ctx;
	try {
		const result = await fn(ctx);
		await audit(db, event, name, auditTarget ? auditTarget(result, ctx) : '', result ?? undefined);
		return { ...(result ?? {}), action: name, ok: true as const } as (T extends void ? Record<never, never> : T) & {
			action: string;
			ok: true;
		};
	} catch (err) {
		if (err instanceof InputError || err instanceof BooksError) {
			return fail(400, { action: name, message: err.message });
		}
		throw err;
	}
}
