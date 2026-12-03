import { AUTH_SECRET } from '$app/env/private';
import { error } from '@sveltejs/kit';

const enc = new TextEncoder();

export const b64url = (bytes: Uint8Array) =>
	btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

const fromB64url = (s: string) =>
	Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));

export const randomBytes = (n: number) => crypto.getRandomValues(new Uint8Array(n));
export const randomToken = (bytes = 32) => b64url(randomBytes(bytes));

export async function sha256(text: string) {
	const digest = await crypto.subtle.digest('SHA-256', enc.encode(text));
	return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

function secret() {
	const s = AUTH_SECRET?.trim();
	if (!s || s.length < 32) error(503, 'The back office is not configured: set AUTH_SECRET (32+ characters).');
	return s;
}

/** HMAC-SHA-256 keyed with AUTH_SECRET, hex encoded. Used for sign-in codes and recovery codes. */
export async function hmac(text: string) {
	const key = await crypto.subtle.importKey('raw', enc.encode(secret()), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
	const sig = await crypto.subtle.sign('HMAC', key, enc.encode(text));
	return [...new Uint8Array(sig)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

/** Constant-time comparison of two equal-length strings. */
export function safeEqual(a: string, b: string) {
	if (a.length !== b.length) return false;
	let diff = 0;
	for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
	return diff === 0;
}

async function aesKey() {
	const raw = await crypto.subtle.digest('SHA-256', enc.encode('finglobe:aes:' + secret()));
	return crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['encrypt', 'decrypt']);
}

/** Encrypts small secrets (2FA keys) for storage. Output: base64url(iv).base64url(ciphertext). */
export async function encrypt(plain: string) {
	const iv = randomBytes(12);
	const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await aesKey(), enc.encode(plain));
	return `${b64url(iv)}.${b64url(new Uint8Array(ct))}`;
}

export async function decrypt(stored: string) {
	const [iv, ct] = stored.split('.');
	const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: fromB64url(iv) }, await aesKey(), fromB64url(ct));
	return new TextDecoder().decode(plain);
}

/** Uniform random integer in [0, max). */
export function randomInt(max: number) {
	const limit = Math.floor(0x1_0000_0000 / max) * max;
	for (;;) {
		const [n] = crypto.getRandomValues(new Uint32Array(1));
		if (n < limit) return n % max;
	}
}
