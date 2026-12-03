import { getDb, today } from '#lib/server/db/index.ts';
import { requireRole } from '#lib/server/auth/guard.ts';
import { action, InputError } from '#lib/server/backoffice/forms.ts';
import { emailStatement } from '#lib/server/backoffice/statements.ts';
import { isDate } from '#lib/server/books/dates.ts';
import type { Actions, PageServerLoad } from './$types';

/** Common periods, ending on the last day of a month. */
function presets(d: string) {
	const [y, m] = d.split('-').map(Number);
	const end = (yy: number, mm: number) => new Date(Date.UTC(yy, mm, 0)).toISOString().slice(0, 10); // mm is 1-based
	const start = (yy: number, mm: number) => `${yy}-${String(mm).padStart(2, '0')}-01`;
	const prev = m === 1 ? [y - 1, 12] : [y, m - 1];
	const q = Math.floor((m - 1) / 3); // current quarter 0..3
	const pq = q === 0 ? [y - 1, 3] : [y, q - 1];
	return [
		{ key: 'last-month', label: 'Last month', from: start(prev[0], prev[1]), to: end(prev[0], prev[1]) },
		{ key: 'last-quarter', label: 'Last quarter', from: start(pq[0], pq[1] * 3 + 1), to: end(pq[0], pq[1] * 3 + 3) },
		{ key: 'ytd', label: 'This year to date', from: `${y}-01-01`, to: d },
		{ key: 'last-year', label: `Last year (${y - 1})`, from: `${y - 1}-01-01`, to: `${y - 1}-12-31` }
	];
}

export const load: PageServerLoad = async ({ locals, url }) => {
	requireRole(locals, 'officer');
	const db = await getDb();
	const d = today();
	const list = presets(d);
	const chosen = list.find((p) => p.key === url.searchParams.get('period'));
	const from = chosen?.from ?? (isDate(url.searchParams.get('from')) ? url.searchParams.get('from')! : list[0].from);
	const to = chosen?.to ?? (isDate(url.searchParams.get('to')) ? url.searchParams.get('to')! : list[0].to);
	const { results: members } = await db
		.prepare("SELECT id, member_no, first_name, surname, email, category FROM members WHERE status = 'active' ORDER BY surname, first_name")
		.all<{ id: number; member_no: string; first_name: string; surname: string; email: string; category: string }>();
	return { presets: list, period: chosen?.key ?? (url.searchParams.has('from') ? 'custom' : list[0].key), from, to: to > d ? d : to, today: d, members };
};

export const actions: Actions = {
	/** Emails statements to up to 5 members (the page calls this repeatedly, showing progress). */
	send: (event) =>
		action(
			event,
			'officer',
			'statement.email_bulk',
			async ({ db, form }) => {
				const from = form.str('from', 10);
				const to = form.str('to', 10);
				if (!isDate(from) || !isDate(to) || from > to) throw new InputError('Choose a valid period.');
				const ids = form.all('member').map(Number).filter(Number.isInteger).slice(0, 5);
				const failed: string[] = [];
				let sent = 0;
				for (const id of ids) {
					try {
						await emailStatement(db, id, from, to);
						sent++;
					} catch (err) {
						console.error('[statement] bulk email failed', id, err);
						failed.push(`Member #${id}: ${err instanceof Error && err.message === 'No email address on file' ? 'no email address' : 'could not be sent'}`);
					}
				}
				return { sent, failed, from, to };
			},
			(r) => `${r.sent} statements · ${r.from} to ${r.to}`
		)
};
