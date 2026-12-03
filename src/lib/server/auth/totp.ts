/** RFC 6238 time-based one-time passwords (Google Authenticator, Microsoft Authenticator, 1Password …). */
import { randomBytes } from './crypto.ts';

const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
const STEP = 30;

export function newTotpSecret() {
	const bytes = randomBytes(20);
	let bits = '';
	for (const b of bytes) bits += b.toString(2).padStart(8, '0');
	let out = '';
	for (let i = 0; i + 5 <= bits.length; i += 5) out += ALPHABET[parseInt(bits.slice(i, i + 5), 2)];
	return out;
}

function base32Decode(s: string) {
	let bits = '';
	for (const c of s.replace(/=+$/, '').toUpperCase()) {
		const v = ALPHABET.indexOf(c);
		if (v < 0) throw new Error('Invalid base32');
		bits += v.toString(2).padStart(5, '0');
	}
	const out = new Uint8Array(Math.floor(bits.length / 8));
	for (let i = 0; i < out.length; i++) out[i] = parseInt(bits.slice(i * 8, i * 8 + 8), 2);
	return out;
}

async function hotp(secret: string, counter: number) {
	const key = await crypto.subtle.importKey('raw', base32Decode(secret), { name: 'HMAC', hash: 'SHA-1' }, false, ['sign']);
	const msg = new DataView(new ArrayBuffer(8));
	msg.setUint32(0, Math.floor(counter / 0x1_0000_0000));
	msg.setUint32(4, counter >>> 0);
	const h = new Uint8Array(await crypto.subtle.sign('HMAC', key, msg.buffer));
	const o = h[h.length - 1] & 0xf;
	const n = ((h[o] & 0x7f) << 24) | (h[o + 1] << 16) | (h[o + 2] << 8) | h[o + 3];
	return String(n % 1_000_000).padStart(6, '0');
}

/**
 * Checks a 6-digit code, allowing one step of clock drift either way.
 * Returns the matched time step (store it to refuse the same code twice), or null.
 */
export async function verifyTotp(secret: string, code: string, lastStep: number | null, now = Date.now()) {
	if (!/^\d{6}$/.test(code)) return null;
	const step = Math.floor(now / 1000 / STEP);
	for (const s of [step, step - 1, step + 1]) {
		if (lastStep !== null && s <= lastStep) continue;
		if ((await hotp(secret, s)) === code) return s;
	}
	return null;
}

export const totpUri = (secret: string, account: string) =>
	`otpauth://totp/${encodeURIComponent(`FinGlobe Back Office:${account}`)}?secret=${secret}&issuer=${encodeURIComponent('FinGlobe Back Office')}&algorithm=SHA1&digits=6&period=30`;

export { hotp as _hotpForTests };
