import type { DB } from '../db/index.ts';
import { decrypt, hmac, randomInt } from './crypto.ts';
import { verifyTotp } from './totp.ts';
import type { StaffRow } from './login.ts';

const RECOVERY_ALPHABET = 'abcdefghjkmnpqrstuvwxyz23456789';

/** Eight one-time recovery codes like "k7m3-qx9p", for when the phone is lost. */
export function newRecoveryCodes() {
	return Array.from({ length: 8 }, () => {
		const c = Array.from({ length: 8 }, () => RECOVERY_ALPHABET[randomInt(RECOVERY_ALPHABET.length)]).join('');
		return `${c.slice(0, 4)}-${c.slice(4)}`;
	});
}

export const hashRecovery = (staffId: number, code: string) => hmac(`recovery:${staffId}:${code.trim().toLowerCase()}`);

/**
 * Checks an authenticator code (6 digits) or a recovery code. Recovery codes work once.
 * Returns which kind matched, or null.
 */
export async function checkSecondFactor(db: DB, staff: StaffRow, input: string): Promise<'totp' | 'recovery' | null> {
	const code = input.replace(/\s/g, '');
	if (/^\d{6}$/.test(code) && staff.totp_secret) {
		const step = await verifyTotp(await decrypt(staff.totp_secret), code, staff.totp_last_step);
		if (step === null) return null;
		await db.prepare('UPDATE staff SET totp_last_step = ? WHERE id = ?').bind(step, staff.id).run();
		return 'totp';
	}
	if (/^[a-z0-9]{4}-?[a-z0-9]{4}$/i.test(code)) {
		const normalised = code.length === 8 ? `${code.slice(0, 4)}-${code.slice(4)}` : code;
		const hash = await hashRecovery(staff.id, normalised);
		const codes: string[] = JSON.parse(staff.recovery_codes ?? '[]');
		if (!codes.includes(hash)) return null;
		await db.prepare('UPDATE staff SET recovery_codes = ? WHERE id = ?').bind(JSON.stringify(codes.filter((c) => c !== hash)), staff.id).run();
		return 'recovery';
	}
	return null;
}
