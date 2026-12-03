const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** 'YYYY-MM' → 'Mar' or 'Mar 2026'. */
export const monthLabel = (m: string, withYear = false) => {
	const [y, mo] = m.split('-').map(Number);
	return withYear ? `${MONTHS[mo - 1]} ${y}` : MONTHS[mo - 1];
};

/** A "nice" axis maximum and tick step (1, 2, 2.5 or 5 × 10ⁿ) covering `max`. */
export function niceScale(max: number, ticks = 4) {
	if (max <= 0) return { max: ticks, step: 1 };
	const raw = max / ticks;
	const pow = 10 ** Math.floor(Math.log10(raw));
	const step = [1, 2, 2.5, 5, 10].map((f) => f * pow).find((s) => s >= raw)!;
	return { max: step * Math.ceil(max / step), step };
}

/** Kobo → compact naira for axis labels: ₦0, ₦50k, ₦1.2m, ₦3bn. */
export function compactNaira(kobo: number) {
	const n = kobo / 100;
	const fmt = (v: number, unit: string) => `₦${Number(v.toFixed(v < 10 ? 1 : 0)).toLocaleString('en-NG')}${unit}`;
	if (Math.abs(n) >= 1e9) return fmt(n / 1e9, 'bn');
	if (Math.abs(n) >= 1e6) return fmt(n / 1e6, 'm');
	if (Math.abs(n) >= 1e3) return fmt(n / 1e3, 'k');
	return `₦${Math.round(n)}`;
}

/** Bar path with 4px rounded data-end (top) anchored square to the baseline. */
export function barPath(x: number, y: number, w: number, h: number, r = 4) {
	if (h <= 0) return '';
	const rr = Math.min(r, w / 2, h);
	return `M${x},${y + h}V${y + rr}Q${x},${y} ${x + rr},${y}H${x + w - rr}Q${x + w},${y} ${x + w},${y + rr}V${y + h}Z`;
}
