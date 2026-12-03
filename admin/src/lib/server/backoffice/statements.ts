/** Member statements: balances and transactions per product over a period, on screen and by email. */
import { esc, layout, p, sendMail } from '@finglobe/shared/server/email.ts';
import { SITE } from '@finglobe/shared/site.ts';
import { ENTRY_LABELS, fmtDate, fullName, naira } from '#lib/backoffice.ts';
import type { DB } from '../db/index.ts';
import { ACC } from '../books/ledger.ts';
import { memberStatement } from '../books/reports.ts';

/** Products shown on a statement, with the side that increases the member's balance. */
const PRODUCTS = [
	{ account: ACC.SAVINGS, title: 'Savings', increase: 'credit' },
	{ account: ACC.SHARES, title: 'Shares', increase: 'credit' },
	{ account: ACC.INVESTMENTS, title: 'Investments', increase: 'credit' },
	{ account: ACC.LOANS, title: 'Loans (principal owed)', increase: 'debit' }
] as const;

export async function buildStatement(db: DB, memberId: number, from: string, to: string) {
	const all = await memberStatement(db, memberId, '0000-01-01', to);
	const sections = PRODUCTS.map((p) => {
		const sign = (l: { debit: number; credit: number }) => (p.increase === 'credit' ? l.credit - l.debit : l.debit - l.credit);
		const lines = all.filter((l) => l.account === p.account);
		const opening = lines.filter((l) => l.entry_date < from).reduce((s, l) => s + sign(l), 0);
		let running = opening;
		const rows = lines
			.filter((l) => l.entry_date >= from)
			.map((l) => {
				running += sign(l);
				return { ...l, change: sign(l), balance: running };
			});
		return { ...p, opening, rows, closing: running };
	}).filter((s) => s.opening || s.rows.length);
	const inPeriod = all.filter((l) => l.entry_date >= from);
	// Income lines: fees and loan interest the member paid in the period.
	const charges = inPeriod.filter((l) => l.account.startsWith('4') && l.credit - l.debit !== 0);
	// Dividends declared to the member (gross; any tax withheld is shown alongside).
	const dividends = inPeriod
		.filter((l) => l.account === '3300' && l.debit - l.credit !== 0)
		.map((l) => ({ ...l, gross: l.debit - l.credit, wht: inPeriod.filter((w) => w.entry_id === l.entry_id && w.account === '2200').reduce((s, w) => s + w.credit - w.debit, 0) }));
	return { sections, charges, dividends };
}

type Member = { first_name: string; other_names: string; surname: string; member_no: string; email: string; category: string };
type Statement = Awaited<ReturnType<typeof buildStatement>>;

const td = 'padding:7px 8px;border-top:1px solid #EEF0F3;font-size:13px;vertical-align:top';
const tdr = `${td};text-align:right;white-space:nowrap`;
const th = 'padding:6px 8px;font-size:11px;letter-spacing:1px;text-transform:uppercase;color:#5A6275;text-align:left';

export function statementMail(m: Member, s: Statement, from: string, to: string) {
	const period = `${fmtDate(from)} – ${fmtDate(to)}`;
	const summary = s.sections.length
		? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse;margin:0 0 20px">
<tr><th style="${th}"></th><th style="${th};text-align:right">Opening</th><th style="${th};text-align:right">Closing</th></tr>
${s.sections.map((x) => `<tr><td style="${td};font-weight:bold">${esc(x.title)}</td><td style="${tdr}">${esc(naira(x.opening))}</td><td style="${tdr};font-weight:bold">${esc(naira(x.closing))}</td></tr>`).join('')}
</table>`
		: p('There are no balances or transactions on your account for this period.');
	const detail = s.sections
		.filter((x) => x.rows.length)
		.map(
			(x) => `<h2 style="margin:18px 0 6px;font-size:16px;color:#1B3A8C">${esc(x.title)}</h2>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse;margin:0 0 8px">
<tr><th style="${th}">Date</th><th style="${th}">Details</th><th style="${th};text-align:right">In / (out)</th><th style="${th};text-align:right">Balance</th></tr>
<tr><td style="${td}">${esc(fmtDate(from))}</td><td style="${td};color:#5A6275">Opening balance</td><td style="${tdr}"></td><td style="${tdr}">${esc(naira(x.opening))}</td></tr>
${x.rows
	.slice(-80)
	.map(
		(r) =>
			`<tr><td style="${td};white-space:nowrap">${esc(fmtDate(r.entry_date))}</td><td style="${td}">${esc(ENTRY_LABELS[r.type] ?? r.type)}${r.memo ? ` · ${esc(r.memo)}` : ''}${r.reversed_by ? ' (reversed)' : ''} <span style="color:#5A6275">#${r.entry_id}</span></td><td style="${tdr}${r.change < 0 ? ';color:#C62B32' : ''}">${esc(naira(r.change))}</td><td style="${tdr}">${esc(naira(r.balance))}</td></tr>`
	)
	.join('')}
</table>`
		)
		.join('');
	const textLines = [
		`Dear ${m.first_name},`,
		'',
		`Here is your FinGlobe Cooperative statement for ${period}.`,
		'',
		...s.sections.map((x) => `${x.title}: opening ${naira(x.opening)}, closing ${naira(x.closing)}`),
		...s.sections
			.filter((x) => x.rows.length)
			.flatMap((x) => ['', x.title.toUpperCase(), ...x.rows.slice(-80).map((r) => `${fmtDate(r.entry_date)}  ${ENTRY_LABELS[r.type] ?? r.type}${r.memo ? ` · ${r.memo}` : ''}  ${naira(r.change)}  bal ${naira(r.balance)}`)]),
		'',
		`If anything looks wrong, reply to this email or WhatsApp ${SITE.whatsapp}.`,
		'',
		'FinGlobe Cooperative'
	];
	return {
		to: m.email,
		subject: `Your FinGlobe statement, ${period}`,
		text: textLines.join('\n'),
		html: layout(
			'Your statement',
			p(`Dear ${esc(m.first_name)},`) +
				p(`Here is your statement for <b>${esc(period)}</b>.`) +
				`<p style="margin:0 0 14px;font-size:13px;color:#5A6275">${esc(fullName(m))} · ${esc(m.member_no)} · ${esc(m.category)}</p>` +
				summary +
				detail +
				(s.dividends.length
					? `<h2 style="margin:18px 0 6px;font-size:16px;color:#1B3A8C">Dividends</h2>` +
						s.dividends
							.map((d) => p(`${esc(fmtDate(d.entry_date))}: ${esc(naira(d.gross))}${d.wht ? ` less ${esc(naira(d.wht))} withholding tax` : ''} · ${esc(d.memo)}`))
							.join('')
					: '') +
				p(`If anything looks wrong, reply to this email or WhatsApp <b>${esc(SITE.whatsapp)}</b>.`)
		)
	};
}

/** Builds and emails one member's statement. Throws on failure. */
export async function emailStatement(db: DB, memberId: number, from: string, to: string) {
	const m = await db.prepare('SELECT * FROM members WHERE id = ?').bind(memberId).first<Member & { id: number }>();
	if (!m) throw new Error('Member not found');
	if (!m.email) throw new Error('No email address on file');
	await sendMail(statementMail(m, await buildStatement(db, memberId, from, to), from, to));
	return m.email;
}
