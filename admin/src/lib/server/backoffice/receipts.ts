/**
 * Receipts (money received from a member) and payment advices (money paid to a member),
 * built from a voucher. Shown as a printable page and sent by email.
 */
import { amountInWords } from '@finglobe/shared/registration.ts';
import { esc, layout, p, rowsTable, sendMail } from '@finglobe/shared/server/email.ts';
import { SITE } from '@finglobe/shared/site.ts';
import { ENTRY_LABELS, fmtDate, fullName, naira } from '#lib/backoffice.ts';
import type { DB } from '../db/index.ts';

/** "₦1,250,000.50" → "One million, two hundred and fifty thousand naira, fifty kobo only". */
export function koboInWords(kobo: number) {
	const n = Math.floor(kobo / 100);
	const k = kobo % 100;
	const naira = n ? amountInWords(n) : 'Zero naira';
	return `${naira}${k ? `, ${amountInWords(k).replace(/ naira$/, '').toLowerCase()} kobo` : ''} only`;
}

export interface Receipt {
	voucher: number;
	date: string;
	type: string;
	title: string;
	kind: 'receipt' | 'payment';
	amount: number;
	words: string;
	via: string;
	reference: string;
	memo: string;
	reversed: boolean;
	member: { id: number; member_no: string; name: string; email: string; category: string };
	items: { label: string; amount: number }[];
}

/** Null when the voucher isn't a member's cash transaction (e.g. a journal or opening balance). */
export async function getReceipt(db: DB, entryId: number): Promise<Receipt | null> {
	const e = await db
		.prepare(
			`SELECT e.id, e.entry_date, e.type, e.memo, e.reference, e.reversed_by, e.reverses,
				m.id AS member_id, m.member_no, m.first_name, m.other_names, m.surname, m.email, m.category
			 FROM journal_entries e JOIN members m ON m.id = e.member_id WHERE e.id = ?`
		)
		.bind(entryId)
		.first<{
			id: number; entry_date: string; type: string; memo: string; reference: string; reversed_by: number | null; reverses: number | null;
			member_id: number; member_no: string; first_name: string; other_names: string; surname: string; email: string; category: string;
		}>();
	if (!e || e.reverses) return null;
	const { results: lines } = await db
		.prepare('SELECT l.account, a.name, a.is_cash, l.debit, l.credit FROM journal_lines l JOIN accounts a ON a.code = l.account WHERE l.entry_id = ? ORDER BY l.id')
		.bind(entryId)
		.all<{ account: string; name: string; is_cash: number; debit: number; credit: number }>();
	const cash = lines.filter((l) => l.is_cash);
	if (!cash.length) return null;
	const net = cash.reduce((s, l) => s + l.debit - l.credit, 0);
	if (!net) return null;
	const kind = net > 0 ? 'receipt' : 'payment';
	const amount = Math.abs(net);
	// What the money was for: the other side of the entry.
	const items = lines
		.filter((l) => !l.is_cash)
		.map((l) => ({ label: ITEM_LABELS[l.account] ?? l.name, amount: kind === 'receipt' ? l.credit - l.debit : l.debit - l.credit }))
		.filter((i) => i.amount !== 0);
	return {
		voucher: e.id,
		date: e.entry_date,
		type: e.type,
		title: kind === 'receipt' ? 'Receipt' : 'Payment advice',
		kind,
		amount,
		words: koboInWords(amount),
		via: cash.map((l) => l.name).join(', '),
		reference: e.reference,
		memo: e.memo,
		reversed: Boolean(e.reversed_by),
		member: { id: e.member_id, member_no: e.member_no, name: fullName(e), email: e.email, category: e.category },
		items
	};
}

const ITEM_LABELS: Record<string, string> = {
	'2000': 'Savings',
	'3000': 'Shares',
	'2100': 'Investment principal',
	'1100': 'Loan principal',
	'4000': 'Loan interest',
	'4100': 'Registration fee',
	'5000': 'Interest on investment',
	'3300': 'Dividend',
	'2200': 'Less withholding tax'
};

export function receiptMail(r: Receipt) {
	const received = r.kind === 'receipt';
	const rows: [string, string][] = [
		[received ? 'Receipt no.' : 'Voucher no.', `#${r.voucher}`],
		['Date', fmtDate(r.date)],
		['Member', `${r.member.name} (${r.member.member_no})`],
		['Transaction', ENTRY_LABELS[r.type] ?? r.type],
		...r.items.map((i) => [i.label, naira(i.amount)] as [string, string]),
		[received ? 'Amount received' : 'Amount paid', naira(r.amount)],
		['In words', r.words],
		[received ? 'Paid into' : 'Paid from', r.via],
		...(r.reference ? [['Reference', r.reference] as [string, string]] : [])
	];
	const first = r.member.name.split(' ')[0];
	const lead = received
		? `Thank you. We have received <b>${esc(naira(r.amount))}</b> from you.`
		: `We have paid <b>${esc(naira(r.amount))}</b> to you. It should reach your account shortly if it hasn't already.`;
	const subject = `${r.title} #${r.voucher}: ${naira(r.amount)} · FinGlobe Cooperative`;
	return {
		to: r.member.email,
		subject,
		text: `Dear ${first},\n\n${lead.replace(/<\/?b>/g, '')}\n\n${rows.map(([k, v]) => `${k}: ${v}`).join('\n')}\n\nPlease keep this for your records. If anything looks wrong, reply to this email or WhatsApp ${SITE.whatsapp}.\n\nFinGlobe Cooperative`,
		html: layout(
			r.title,
			p(`Dear ${esc(first)},`) + p(lead) + rowsTable(rows) + p(`Please keep this for your records. If anything looks wrong, reply to this email or WhatsApp <b>${esc(SITE.whatsapp)}</b>.`)
		)
	};
}

export type MailOutcome = { emailedTo: string } | { emailError: string } | Record<never, never>;

/** Emails the receipt for a voucher. Never throws: the transaction is already recorded. */
export async function emailReceipt(db: DB, entryId: number): Promise<MailOutcome> {
	try {
		const r = await getReceipt(db, entryId);
		if (!r) return { emailError: 'This voucher has no receipt to send.' };
		if (!r.member.email) return { emailError: 'No receipt was emailed: this member has no email address on file.' };
		await sendMail(receiptMail(r));
		return { emailedTo: r.member.email };
	} catch (err) {
		console.error('[receipt] email failed', err);
		return { emailError: 'The transaction was recorded, but the receipt email could not be sent. Try again from the receipt page.' };
	}
}

/** Result of a recorded transaction, emailing the receipt when the form's "email_receipt" box was ticked. */
export async function recorded(db: DB, form: { bool(key: string): boolean }, entryId: number) {
	return { entryId, ...(form.bool('email_receipt') ? await emailReceipt(db, entryId) : {}) } as { entryId: number; emailedTo?: string; emailError?: string };
}
