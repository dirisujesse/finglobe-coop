import type { Cookies } from '@sveltejs/kit';
import type { DB } from '../db/index.ts';
import { randomToken, sha256 } from './crypto.ts';

export const COOKIE = 'fg_admin';
const SESSION_MS = 12 * 60 * 60 * 1000; // signed in for up to 12 hours
const IDLE_MS = 2 * 60 * 60 * 1000; // …or until 2 hours without activity
const PENDING_MS = 10 * 60 * 1000; // waiting for the 2FA code

export type Role = 'admin' | 'officer' | 'viewer';

export interface StaffSession {
	sessionId: string;
	staffId: number;
	email: string;
	name: string;
	role: Role;
	/** False while a staff member with 2FA still has to enter their authenticator code. */
	mfaOk: boolean;
	totpEnabled: boolean;
}

const cookieOptions = (secure: boolean) =>
	({ path: '/', httpOnly: true, sameSite: 'lax', secure }) as const;

export async function createSession(
	db: DB,
	cookies: Cookies,
	opts: { staffId: number; mfaOk: boolean; ip: string; userAgent: string; secure: boolean }
) {
	const token = randomToken();
	const now = Date.now();
	await db
		.prepare(
			'INSERT INTO sessions (id, staff_id, mfa_ok, created_at, last_seen_at, expires_at, ip, user_agent) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
		)
		.bind(await sha256(token), opts.staffId, opts.mfaOk ? 1 : 0, now, now, now + (opts.mfaOk ? SESSION_MS : PENDING_MS), opts.ip, opts.userAgent.slice(0, 300))
		.run();
	cookies.set(COOKIE, token, { ...cookieOptions(opts.secure), maxAge: SESSION_MS / 1000 });
}

/** Marks a pending session as fully signed in after the 2FA code. */
export async function completeMfa(db: DB, sessionId: string) {
	const now = Date.now();
	await db.prepare('UPDATE sessions SET mfa_ok = 1, expires_at = ?, last_seen_at = ? WHERE id = ?').bind(now + SESSION_MS, now, sessionId).run();
}

export async function readSession(db: DB, cookies: Cookies): Promise<StaffSession | null> {
	const token = cookies.get(COOKIE);
	if (!token) return null;
	const id = await sha256(token);
	const row = await db
		.prepare(
			`SELECT s.id, s.staff_id, s.mfa_ok, s.expires_at, s.last_seen_at, st.email, st.name, st.role, st.active, st.totp_enabled
			 FROM sessions s JOIN staff st ON st.id = s.staff_id WHERE s.id = ?`
		)
		.bind(id)
		.first<{ id: string; staff_id: number; mfa_ok: number; expires_at: number; last_seen_at: number; email: string; name: string; role: Role; active: number; totp_enabled: number }>();
	const now = Date.now();
	if (!row || !row.active || row.expires_at < now || (row.mfa_ok && now - row.last_seen_at > IDLE_MS)) {
		if (row) await db.prepare('DELETE FROM sessions WHERE id = ?').bind(id).run();
		return null;
	}
	// Refresh the idle timer at most once a minute.
	if (now - row.last_seen_at > 60_000) {
		await db.prepare('UPDATE sessions SET last_seen_at = ? WHERE id = ?').bind(now, id).run();
	}
	return {
		sessionId: row.id,
		staffId: row.staff_id,
		email: row.email,
		name: row.name,
		role: row.role,
		mfaOk: Boolean(row.mfa_ok),
		totpEnabled: Boolean(row.totp_enabled)
	};
}

export async function destroySession(db: DB, cookies: Cookies) {
	const token = cookies.get(COOKIE);
	if (token) await db.prepare('DELETE FROM sessions WHERE id = ?').bind(await sha256(token)).run();
	cookies.delete(COOKIE, { path: '/' });
}

/** Signs a staff member out everywhere (e.g. when deactivated or 2FA is reset). */
export const destroyAllSessions = (db: DB, staffId: number) =>
	db.prepare('DELETE FROM sessions WHERE staff_id = ?').bind(staffId).run();
