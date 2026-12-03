/** Calendar helpers on 'YYYY-MM-DD' strings (no time zones involved). */

const parse = (d: string) => {
	const [y, m, day] = d.split('-').map(Number);
	return { y, m, day };
};
const fmt = (y: number, m: number, d: number) =>
	`${String(y).padStart(4, '0')}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
const daysInMonth = (y: number, m: number) => new Date(Date.UTC(y, m, 0)).getUTCDate();

/** 2026-01-31 + 1 month → 2026-02-28 (clamped to the month's last day). */
export function addMonths(date: string, months: number) {
	const { y, m, day } = parse(date);
	const total = y * 12 + (m - 1) + months;
	const ny = Math.floor(total / 12);
	const nm = (total % 12) + 1;
	return fmt(ny, nm, Math.min(day, daysInMonth(ny, nm)));
}

export function daysBetween(from: string, to: string) {
	return Math.round((Date.parse(to + 'T00:00:00Z') - Date.parse(from + 'T00:00:00Z')) / 86_400_000);
}

export const isDate = (s: unknown): s is string =>
	typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s + 'T00:00:00Z'));
