/** Display helpers for the mail pages (browser-safe). */
import { fmtDate } from '#lib/backoffice.ts';

/** Short time for lists: '14:05' today (Nigerian time), '3 Dec' this year, else '3 Dec 2025'. */
export function when(iso: string) {
	const shift = (d: Date) => new Date(d.getTime() + 60 * 60 * 1000).toISOString();
	const t = shift(new Date(iso));
	const now = shift(new Date());
	if (t.slice(0, 10) === now.slice(0, 10)) return t.slice(11, 16);
	const d = fmtDate(t);
	return t.slice(0, 4) === now.slice(0, 4) ? d.replace(/ \d{4}$/, '') : d;
}

export const fmtSize = (n: number) => (n < 1024 ? `${n} B` : n < 1048576 ? `${Math.round(n / 1024)} KB` : `${(n / 1048576).toFixed(1)} MB`);

export const STATUS_LABEL: Record<string, string> = { open: 'Open', pending: 'Waiting on them', closed: 'Closed', spam: 'Spam' };
