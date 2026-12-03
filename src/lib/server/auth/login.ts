/** Email one-time-code sign-in for @finglobecoop.com staff. */
import { ADMIN_EMAILS } from '$app/env/private';
import type { DB } from '../db/index.ts';
import { hmac, randomInt, safeEqual } from './crypto.ts';

export const STAFF_DOMAIN = 'finglobecoop.com';
export const CODE_MINUTES = 10;
/** Remembers which address a code was sent to, between the two sign-in screens. */
export const LOGIN_COOKIE = 'fg_login_email';
const MAX_ATTEMPTS = 5;

export const normaliseEmail = (e: string) => e.trim().toLowerCase();
export const isStaffDomain = (email: string) => email.endsWith('@' + STAFF_DOMAIN) && /^[^\s@]+@[^\s@]+$/.test(email);

const bootstrapAdmins = () =>
	(ADMIN_EMAILS ?? '')
		.split(/[,\s]+/)
		.map(normaliseEmail)
		.filter(isStaffDomain);

export interface StaffRow {
	id: number;
	email: string;
	name: string;
	role: 'admin' | 'officer' | 'viewer';
	active: number;
	totp_enabled: number;
	totp_secret: string | null;
	totp_last_step: number | null;
	recovery_codes: string | null;
}

/** Finds an active staff member; bootstrap admins (ADMIN_EMAILS) are created on first sign-in. */
export async function findStaff(db: DB, email: string): Promise<StaffRow | null> {
	let row = await db.prepare('SELECT * FROM staff WHERE email = ?').bind(email).first<StaffRow>();
	if (!row && bootstrapAdmins().includes(email)) {
		await db.prepare("INSERT INTO staff (email, role) VALUES (?, 'admin')").bind(email).run();
		row = await db.prepare('SELECT * FROM staff WHERE email = ?').bind(email).first<StaffRow>();
	}
	return row && row.active ? row : null;
}

/**
 * Rate limits: one code a minute and five an hour per address, and twenty per hour per IP.
 * Returns a reason when a new code may not be sent.
 */
export async function rateLimited(db: DB, email: string, ip: string) {
	const now = Date.now();
	const r = await db
		.prepare(
			`SELECT
				(SELECT COUNT(*) FROM login_codes WHERE email = ?1 AND created_at > ?2) AS minute,
				(SELECT COUNT(*) FROM login_codes WHERE email = ?1 AND created_at > ?3) AS hour,
				(SELECT COUNT(*) FROM login_codes WHERE ip = ?4 AND created_at > ?3) AS ip_hour`
		)
		.bind(email, now - 60_000, now - 3_600_000, ip)
		.first<{ minute: number; hour: number; ip_hour: number }>();
	if (!r) return null;
	if (r.minute > 0) return 'Please wait a minute before asking for another code.';
	if (r.hour >= 5 || r.ip_hour >= 20) return 'Too many codes requested. Please try again in an hour.';
	return null;
}

export async function issueCode(db: DB, email: string, ip: string) {
	const code = String(randomInt(1_000_000)).padStart(6, '0');
	const now = Date.now();
	// Older codes stop working as soon as a new one is issued.
	await db.batch([
		db.prepare('UPDATE login_codes SET used = 1 WHERE email = ? AND used = 0').bind(email),
		db
			.prepare('INSERT INTO login_codes (email, code_hash, ip, created_at, expires_at) VALUES (?, ?, ?, ?, ?)')
			.bind(email, await hmac(`${email}:${code}`), ip, now, now + CODE_MINUTES * 60_000),
		// Housekeeping
		db.prepare('DELETE FROM login_codes WHERE created_at < ?').bind(now - 7 * 86_400_000),
		db.prepare('DELETE FROM sessions WHERE expires_at < ?').bind(now)
	]);
	return code;
}

/** Checks a sign-in code. Each code allows five attempts and works once. */
export async function checkCode(db: DB, email: string, code: string): Promise<'ok' | 'invalid' | 'expired'> {
	const row = await db
		.prepare('SELECT id, code_hash, attempts, expires_at FROM login_codes WHERE email = ? AND used = 0 ORDER BY created_at DESC LIMIT 1')
		.bind(email)
		.first<{ id: number; code_hash: string; attempts: number; expires_at: number }>();
	if (!row || row.expires_at < Date.now() || row.attempts >= MAX_ATTEMPTS) return 'expired';
	const ok = /^\d{6}$/.test(code) && safeEqual(row.code_hash, await hmac(`${email}:${code}`));
	if (!ok) {
		await db.prepare('UPDATE login_codes SET attempts = attempts + 1 WHERE id = ?').bind(row.id).run();
		return row.attempts + 1 >= MAX_ATTEMPTS ? 'expired' : 'invalid';
	}
	await db.prepare('UPDATE login_codes SET used = 1 WHERE id = ?').bind(row.id).run();
	return 'ok';
}
