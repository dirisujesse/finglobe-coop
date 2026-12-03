/**
 * Savings arrears: how far each member is behind their agreed monthly contribution.
 *
 * A month counts once it has ended. Starting from the later of the month the member joined and
 * the "count from" setting (or the first transaction in the books), a member is expected to have
 * saved their agreed amount for every completed month. Paying early or catching up later both
 * count, so arrears are simply what was expected minus what was paid in that window.
 */
import { esc, layout, p, rowsTable, sendMail } from '@finglobe/shared/server/email.ts';
import { SITE } from '@finglobe/shared/site.ts';
import { monthName, naira } from '#lib/backoffice.ts';
import type { DB } from '../db/index.ts';
import { getSettings } from '../settings.ts';

const monthIndex = (ym: string) => Number(ym.slice(0, 4)) * 12 + Number(ym.slice(5, 7)) - 1;
const fromIndex = (i: number) => `${Math.floor(i / 12)}-${String((i % 12) + 1).padStart(2, '0')}`;

export interface ArrearsRow {
	id: number;
	member_no: string;
	first_name: string;
	surname: string;
	email: string;
	category: string;
	monthly_savings: number;
	since: string; // first month counted, YYYY-MM
	monthsDue: number;
	expected: number;
	paid: number;
	arrears: number;
	monthsBehind: number;
	lastPaid: string | null;
	/** The last six completed months, oldest first: what was paid in each (-1 = not counted). */
	recent: { month: string; paid: number }[];
}

export async function trackingStart(db: DB) {
	const s = await getSettings(db);
	if (s.savings_tracking_from) return s.savings_tracking_from.slice(0, 7);
	const first = await db.prepare("SELECT MIN(entry_date) AS d FROM journal_entries WHERE type <> 'opening_balance'").first<{ d: string | null }>();
	return first?.d?.slice(0, 7) ?? null;
}

export async function savingsArrears(db: DB, today: string, memberId?: number): Promise<{ rows: ArrearsRow[]; start: string | null }> {
	const start = await trackingStart(db);
	const { results: members } = await db
		.prepare(
			`SELECT id, member_no, first_name, surname, email, category, monthly_savings, joined_on FROM members
			 WHERE status = 'active' AND monthly_savings > 0 ${memberId ? 'AND id = ?' : ''} ORDER BY surname, first_name`
		)
		.bind(...(memberId ? [memberId] : []))
		.all<{ id: number; member_no: string; first_name: string; surname: string; email: string; category: string; monthly_savings: number; joined_on: string }>();
	if (!start || !members.length) return { rows: [], start };

	const current = monthIndex(today);
	const earliest = Math.max(monthIndex(start), Math.min(...members.map((m) => monthIndex(m.joined_on))), current - 120);
	const { results: payments } = await db
		.prepare(
			`SELECT l.member_id, substr(e.entry_date, 1, 7) AS month, SUM(l.credit - l.debit) AS paid, MAX(e.entry_date) AS last
			 FROM journal_lines l JOIN journal_entries e ON e.id = l.entry_id
			 WHERE l.account = '2000' AND e.type = 'savings_deposit' AND e.reversed_by IS NULL AND e.entry_date >= ?
			 ${memberId ? 'AND l.member_id = ?' : ''}
			 GROUP BY l.member_id, month`
		)
		.bind(`${fromIndex(earliest)}-01`, ...(memberId ? [memberId] : []))
		.all<{ member_id: number; month: string; paid: number; last: string }>();
	const byMember = new Map<number, Map<string, { paid: number; last: string }>>();
	for (const r of payments) {
		if (!byMember.has(r.member_id)) byMember.set(r.member_id, new Map());
		byMember.get(r.member_id)!.set(r.month, { paid: r.paid, last: r.last });
	}

	const rows = members.map((m) => {
		const first = Math.max(monthIndex(start), monthIndex(m.joined_on));
		const monthsDue = Math.max(0, current - first); // completed months only
		const months = byMember.get(m.id) ?? new Map();
		let paid = 0;
		let lastPaid: string | null = null;
		for (const [month, v] of months) {
			if (monthIndex(month) >= first) paid += v.paid;
			if (!lastPaid || v.last > lastPaid) lastPaid = v.last;
		}
		const expected = monthsDue * m.monthly_savings;
		const arrears = Math.max(0, expected - paid);
		return {
			id: m.id,
			member_no: m.member_no,
			first_name: m.first_name,
			surname: m.surname,
			email: m.email,
			category: m.category,
			monthly_savings: m.monthly_savings,
			since: fromIndex(first),
			monthsDue,
			expected,
			paid,
			arrears,
			monthsBehind: Math.ceil(arrears / m.monthly_savings),
			lastPaid,
			recent: Array.from({ length: 6 }, (_, i) => {
				const month = fromIndex(current - 6 + i); // the six most recent completed months
				return { month, paid: monthIndex(month) >= first ? (months.get(month)?.paid ?? 0) : -1 };
			})
		};
	});
	rows.sort((a, b) => b.arrears - a.arrears || a.surname.localeCompare(b.surname));
	return { rows, start };
}

export function reminderMail(r: ArrearsRow, today: string) {
	const rows: [string, string][] = [
		['Agreed monthly savings', naira(r.monthly_savings)],
		['Counted from', monthName(r.since)],
		['Expected to date', naira(r.expected)],
		['Received', naira(r.paid)],
		['Outstanding', naira(r.arrears)]
	];
	const lead = `Our records show your savings are <b>${esc(naira(r.arrears))}</b> behind (about ${r.monthsBehind} month${r.monthsBehind === 1 ? '' : 's'}) as of the end of ${esc(monthName(fromIndex(monthIndex(today) - 1)))}.`;
	return {
		to: r.email,
		subject: `Savings reminder: ${naira(r.arrears)} outstanding · FinGlobe Cooperative`,
		text: `Dear ${r.first_name},\n\n${lead.replace(/<\/?b>/g, '')}\n\n${rows.map(([k, v]) => `${k}: ${v}`).join('\n')}\n\nPlease bring your savings up to date at your earliest convenience. If you have already paid, thank you, and please reply with your payment details so we can update your record. Questions? Reply to this email or WhatsApp ${SITE.whatsapp}.\n\nFinGlobe Cooperative`,
		html: layout(
			'A reminder about your savings',
			p(`Dear ${esc(r.first_name)},`) +
				p(lead) +
				rowsTable(rows) +
				p('Please bring your savings up to date at your earliest convenience. If you have already paid, thank you, and please reply with your payment details so we can update your record.') +
				p(`Questions? Reply to this email or WhatsApp <b>${esc(SITE.whatsapp)}</b>.`)
		)
	};
}

export async function sendReminder(db: DB, memberId: number, today: string) {
	const { rows } = await savingsArrears(db, today, memberId);
	const r = rows[0];
	if (!r) throw new Error('Not tracked');
	if (!r.arrears) throw new Error('Up to date');
	if (!r.email) throw new Error('No email address on file');
	await sendMail(reminderMail(r, today));
	return r;
}
