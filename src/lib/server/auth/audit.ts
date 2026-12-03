import type { RequestEvent } from '@sveltejs/kit';
import type { DB } from '../db/index.ts';

/** Records who did what. Never throws: auditing must not break the action itself. */
export async function audit(db: DB, event: Pick<RequestEvent, 'locals' | 'getClientAddress'>, action: string, target = '', details?: unknown, staffId?: number) {
	try {
		let ip = '';
		try {
			ip = event.getClientAddress();
		} catch {
			// not available in some environments
		}
		await db
			.prepare('INSERT INTO audit_log (staff_id, action, target, details, ip) VALUES (?, ?, ?, ?, ?)')
			.bind(staffId ?? event.locals.staff?.staffId ?? null, action, target, details === undefined ? null : JSON.stringify(details), ip)
			.run();
	} catch (err) {
		console.error('[audit] failed to record', action, err);
	}
}
