/**
 * Money is stored and calculated in kobo (integer), never in floating-point naira.
 * ₦1 = 100 kobo.
 */

export const KOBO = 100;

/** "1,250,000.50" / "1250000" → 125000050 kobo. Returns null for anything that isn't a valid amount. */
export function parseNaira(input: string | number | null | undefined): number | null {
	if (input === null || input === undefined) return null;
	const s = String(input).replace(/[₦,\s]/g, '');
	if (!/^\d+(\.\d{1,2})?$/.test(s)) return null;
	const [whole, frac = ''] = s.split('.');
	const kobo = Number(whole) * KOBO + Number(frac.padEnd(2, '0'));
	return Number.isSafeInteger(kobo) ? kobo : null;
}

/** 125000050 → "₦1,250,000.50" (kobo shown only when non-zero unless `always` is set). */
export function naira(kobo: number, opts: { always?: boolean; sign?: boolean } = {}) {
	const neg = kobo < 0;
	const abs = Math.abs(Math.round(kobo));
	const whole = Math.floor(abs / KOBO).toLocaleString('en-NG');
	const frac = abs % KOBO;
	const body = frac || opts.always ? `${whole}.${String(frac).padStart(2, '0')}` : whole;
	return `${neg ? '−' : opts.sign ? '+' : ''}₦${body}`;
}

/** Kobo → plain "1250000.50" for inputs and CSV. */
export const nairaPlain = (kobo: number) => (kobo / KOBO).toFixed(2);

/** Rate in basis points (1000 = 10%) → "10%". */
export const percent = (bp: number) => `${(bp / 100).toLocaleString('en-NG', { maximumFractionDigits: 2 })}%`;
