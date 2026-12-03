import { getDb, today } from '#lib/server/db/index.ts';
import { requireRole } from '#lib/server/auth/guard.ts';
import { action, InputError } from '#lib/server/backoffice/forms.ts';
import { cashAccounts } from '#lib/server/backoffice/members.ts';
import { emailReceipt } from '#lib/server/backoffice/receipts.ts';
import { ACC, checkAccount, entryStatements } from '#lib/server/books/ledger.ts';
import { isDate } from '#lib/server/books/dates.ts';
import { parseNaira } from '@finglobe/shared/money.ts';
import { monthName } from '#lib/backoffice.ts';
import type { D1PreparedStatement } from '@cloudflare/workers-types/index.ts';
import type { Actions, PageServerLoad } from './$types';


export const load: PageServerLoad = async ({ locals, url }) => {
	requireRole(locals, 'officer');
	const db = await getDb();
	const d = today();
	const date = isDate(url.searchParams.get('date')) && url.searchParams.get('date')! <= d ? url.searchParams.get('date')! : d;
	const { results: members } = await db
		.prepare(
			`SELECT m.id, m.member_no, m.first_name, m.surname, m.category, m.monthly_savings, m.email,
				COALESCE((SELECT SUM(l.credit - l.debit) FROM journal_lines l JOIN journal_entries e ON e.id = l.entry_id
					WHERE l.member_id = m.id AND l.account = '2000' AND e.type = 'savings_deposit' AND e.reversed_by IS NULL
					AND substr(e.entry_date, 1, 7) = ?), 0) AS paid
			 FROM members m WHERE m.status = 'active' ORDER BY m.surname, m.first_name`
		)
		.bind(date.slice(0, 7))
		.all<{ id: number; member_no: string; first_name: string; surname: string; category: string; monthly_savings: number; email: string; paid: number }>();
	return { date, month: monthName(date), today: d, members, cash: await cashAccounts(db) };
};

export const actions: Actions = {
	/** Records many members' savings at once: one voucher each, all saved together or not at all. */
	record: (event) =>
		action(
			event,
			'officer',
			'savings.bulk',
			async ({ db, form, staff }) => {
				const date = form.date('date');
				const via = form.required('via', 'Received into');
				await checkAccount(db, via, { cash: true });
				const reference = form.str('reference', 120);
				const memo = form.str('memo', 300) || `Monthly savings, ${monthName(date)}`;
				const ids = form.all('member_id').map(Number);
				const amounts = form.all('amount', 40);
				const rows = ids
					.map((id, i) => ({ id, raw: amounts[i] ?? '' }))
					.filter((r) => r.raw)
					.map((r) => {
						const amount = parseNaira(r.raw);
						if (amount === null || amount <= 0) throw new InputError(`“${r.raw}” isn’t a valid amount.`);
						return { id: r.id, amount };
					});
				if (!rows.length) throw new InputError('Enter an amount for at least one member.');
				if (rows.length > 500) throw new InputError('Record at most 500 contributions at a time.');
				if (new Set(rows.map((r) => r.id)).size !== rows.length) throw new InputError('A member appears twice.');
				const { results: active } = await db
					.prepare("SELECT id FROM members WHERE status = 'active' AND id IN (SELECT value FROM json_each(?))")
					.bind(JSON.stringify(rows.map((r) => r.id)))
					.all<{ id: number }>();
				if (active.length !== rows.length) throw new InputError('Some of these members are no longer active. Reload the page and try again.');

				const uids: string[] = [];
				const statements: D1PreparedStatement[] = [];
				for (const r of rows) {
					const e = entryStatements(db, {
						date,
						type: 'savings_deposit',
						memo,
						reference,
						memberId: r.id,
						createdBy: staff.staffId,
						lines: [
							{ account: via, debit: r.amount },
							{ account: ACC.SAVINGS, credit: r.amount, memberId: r.id }
						]
					});
					uids.push(e.uid);
					statements.push(...e.statements);
				}
				await db.batch(statements);
				const { results: vouchers } = await db
					.prepare('SELECT e.id, e.member_id, m.email FROM journal_entries e JOIN members m ON m.id = e.member_id WHERE e.uid IN (SELECT value FROM json_each(?)) ORDER BY e.id')
					.bind(JSON.stringify(uids))
					.all<{ id: number; member_id: number; email: string }>();
				return {
					count: rows.length,
					total: rows.reduce((s, r) => s + r.amount, 0),
					first: vouchers[0]?.id,
					last: vouchers.at(-1)?.id,
					date,
					/** Vouchers whose receipts the page should email next, in small batches. */
					toEmail: form.bool('email_receipts') ? vouchers.filter((v) => v.email).map((v) => v.id) : []
				};
			},
			(r) => `${r.count} contributions · vouchers ${r.first}–${r.last}`
		),

	/** Emails receipts for up to 10 vouchers (the page calls this repeatedly). */
	email_receipts: (event) =>
		action(event, 'officer', 'receipt.email_bulk', async ({ db, form }) => {
			const ids = form.all('voucher').map(Number).filter(Number.isInteger).slice(0, 10);
			const failed: string[] = [];
			let sent = 0;
			for (const id of ids) {
				const r = await emailReceipt(db, id);
				if ('emailedTo' in r) sent++;
				else if ('emailError' in r) failed.push(`Voucher #${id}: ${r.emailError}`);
			}
			return { sent, failed };
		}, (r) => `${r.sent} receipts emailed`)
};
