/**
 * Transactional email through Cloudflare Email Sending (the `EMAIL` binding in wrangler.jsonc).
 * Sender domain: mail.finglobecoop.com. Replies go to info@finglobecoop.com unless overridden.
 */
import { dev } from '$app/env';
import {
	DECLARATIONS,
	formatNaira,
	fullName,
	type RegistrationForm
} from '../registration.ts';
import { SITE } from '../site.ts';
import { bindings } from './cf.ts';

/** The back office lives on its own subdomain; kept server-side so it never appears in public pages. */
const BACK_OFFICE = 'https://admin.finglobecoop.com';

export const FROM = { name: 'FinGlobe Cooperative', email: 'no-reply@mail.finglobecoop.com' };


export interface Mail {
	to: string | string[];
	subject: string;
	text: string;
	html: string;
	replyTo?: string;
}

/** Sends an email. Throws on failure; callers decide whether that matters. */
export async function sendMail(mail: Mail) {
	const env = bindings();
	if (dev) {
		// Local development: the email binding is simulated, so show the content in the terminal too.
		console.info(`\n[email] to=${[mail.to].flat().join(', ')} subject="${mail.subject}"\n${mail.text}\n`);
	}
	if (!env?.EMAIL) {
		if (dev) return;
		throw new Error('The EMAIL binding is not configured (wrangler.jsonc → send_email).');
	}
	await env.EMAIL.send({
		from: FROM,
		to: mail.to,
		replyTo: mail.replyTo ?? SITE.email,
		subject: mail.subject,
		text: mail.text,
		html: mail.html
	});
}

// ---------------------------------------------------------------------------
// Templates

export const esc = (s: string) =>
	s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

/** Minimal, email-client-safe HTML wrapper in the site's colours. */
export function layout(title: string, body: string) {
	return `<!doctype html><html><body style="margin:0;background:#F7F7F4;font-family:Arial,Helvetica,sans-serif;color:#0E1B3D">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#F7F7F4;padding:24px 12px"><tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;background:#ffffff;border:1px solid #E3E5EA;border-radius:8px">
<tr><td style="padding:20px 28px;border-bottom:3px solid #C62B32;font-size:20px;color:#1B3A8C"><span style="font-weight:500">fin</span><b>Globe</b> <span style="font-size:11px;letter-spacing:3px;color:#5A6275">COOPERATIVE</span></td></tr>
<tr><td style="padding:28px">
<h1 style="margin:0 0 16px;font-size:22px;line-height:1.3">${esc(title)}</h1>
${body}
</td></tr>
<tr><td style="padding:16px 28px;border-top:1px solid #EEF0F3;font-size:12px;line-height:1.5;color:#5A6275">${esc(SITE.legalName)} · Reg. No. ${SITE.registrationNumber}<br>${esc(SITE.address.streetAddress)}, ${esc(SITE.address.addressLocality)}, ${esc(SITE.address.addressRegion)}</td></tr>
</table></td></tr></table></body></html>`;
}

export const p = (html: string) => `<p style="margin:0 0 14px;font-size:15px;line-height:1.6">${html}</p>`;

export function rowsTable(rows: [string, string][]) {
	return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse;margin:0 0 18px;font-size:14px">${rows
		.map(
			([k, v]) =>
				`<tr><td style="padding:8px 10px 8px 0;border-top:1px solid #EEF0F3;color:#5A6275;vertical-align:top;width:40%">${esc(k)}</td><td style="padding:8px 0;border-top:1px solid #EEF0F3;font-weight:bold">${esc(v)}</td></tr>`
		)
		.join('')}</table>`;
}

const rowsText = (rows: [string, string][]) => rows.map(([k, v]) => `${k}: ${v}`).join('\n');

function planRows(f: RegistrationForm): [string, string][] {
	const rows: [string, string][] = [];
	if (f.inv) rows.push(['Investment', `${formatNaira(+f.invAmt)} · ${f.invTenure} · ${f.invLiq}${f.invDate ? ` · from ${f.invDate}` : ''}`]);
	if (f.sav) rows.push(['Monthly savings', `${formatNaira(+f.savAmt)} · ${f.savTenure} · ${f.savLiq}${f.savDate ? ` · from ${f.savDate}` : ''}`]);
	if (f.sh) rows.push(['Shareholding', `${formatNaira(+f.shAmt)}${f.shDate ? ` · from ${f.shDate}` : ''}`]);
	return rows;
}

/** Alert to the cooperative about a new application. Reply goes straight to the applicant. */
export function applicationAlert(f: RegistrationForm, ref: string, photoStored: boolean): Mail {
	const name = fullName(f);
	const rows: [string, string][] = [
		['Reference', ref],
		['Membership', f.cat],
		['Name', name],
		['Email', f.email],
		['WhatsApp', f.whatsapp],
		...(f.otherPhone ? [['Other phone', f.otherPhone] as [string, string]] : []),
		['Preferred channel', f.channel],
		['Address', f.address],
		['Sources of funds', [...f.sources, f.otherSource].filter(Boolean).join(', ')],
		['Bank', `${f.bank} · ${f.acctNo} · ${f.acctName}`],
		...planRows(f),
		['Next of kin', `${f.nokName}${f.nokRel ? ` (${f.nokRel})` : ''} · ${f.nokPhone}`],
		['Passport photo', photoStored ? 'Uploaded' : 'Not provided / not stored']
	];
	const subject = `New ${f.cat} application: ${name} (${ref})`;
	return {
		to: '', // set by caller
		replyTo: f.email,
		subject,
		text: `A new membership application was submitted.\n\n${rowsText(rows)}\n\nReply to this email to contact the applicant. Review it in the back office: ${BACK_OFFICE}/applications/${ref}`,
		html: layout(
			'New membership application',
			p(`A new <b>${esc(f.cat)}</b> application was submitted. Reply to this email to contact the applicant.`) +
				rowsTable(rows) +
				p(`<a href="${BACK_OFFICE}/applications/${encodeURIComponent(ref)}" style="color:#1B3A8C;font-weight:bold">Review in the back office →</a>`)
		)
	};
}

/** Confirmation to the applicant. */
export function applicationReceipt(f: RegistrationForm, ref: string): Mail {
	const rows: [string, string][] = [['Reference', ref], ['Membership', f.cat], ...planRows(f)];
	const greeting = `Dear ${f.firstName},`;
	const next = `Our Administrative Secretary will verify your details and contact you by ${f.channel} within 24 working hours with next steps and payment instructions.`;
	return {
		to: f.email,
		subject: `We've received your FinGlobe application (${ref})`,
		text: `${greeting}\n\nThank you for applying to join FinGlobe Cooperative. Your application has been received.\n\n${rowsText(rows)}\n\n${next}\n\nPlease keep your reference number. Questions? Reply to this email or WhatsApp ${SITE.whatsapp}.\n\nYou declared:\n${DECLARATIONS.map((d) => `- ${d}`).join('\n')}\n\nFinGlobe Cooperative`,
		html: layout(
			'Application received',
			p(esc(greeting)) +
				p('Thank you for applying to join FinGlobe Cooperative. Your application has been received.') +
				rowsTable(rows) +
				p(esc(next)) +
				p(`Please keep your reference number. Questions? Reply to this email or WhatsApp <b>${esc(SITE.whatsapp)}</b>.`)
		)
	};
}

/** One-time sign-in code for the back office. */
export function signInCode(code: string, minutes: number): Omit<Mail, 'to'> {
	return {
		subject: `${code} is your FinGlobe back-office sign-in code`,
		text: `Your sign-in code is ${code}. It expires in ${minutes} minutes.\n\nIf you didn't try to sign in, you can ignore this email; nobody can sign in without the code.`,
		html: layout(
			'Your sign-in code',
			p('Use this code to sign in to the FinGlobe back office:') +
				`<p style="margin:0 0 18px;font:bold 32px/1 'Courier New',monospace;letter-spacing:8px;color:#1B3A8C">${esc(code)}</p>` +
				p(`It expires in ${minutes} minutes. If you didn't try to sign in, ignore this email; nobody can sign in without the code.`)
		)
	};
}
