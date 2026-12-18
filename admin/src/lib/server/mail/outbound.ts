/** Replies and new emails from a shared mailbox, through the EMAIL (Email Sending) binding. */
import { dev } from '$app/env';
import type { EmailAttachment } from '@cloudflare/workers-types/index.ts';
import { bindings } from '@finglobe/shared/server/cf.ts';
import { InputError } from '../backoffice/forms.ts';
import { nowIso, type DB } from '../db/index.ts';
import type { StaffSession } from '../auth/session.ts';
import { storeAttachments, type AttachmentIn } from './attachments.ts';
import {
	baseSubject,
	canSendFrom,
	canWork,
	clampBytes,
	escapeHtml,
	formatAddr,
	messageIds,
	newToken,
	parseAddressList,
	snippetOf,
	textToHtml,
	threadRef,
	type Addr,
	type Mailbox,
	type Scope,
	type Thread
} from './common.ts';

export const MAX_FILES = 10;
export const MAX_UPLOAD = 15 * 1024 * 1024;

/** Files chosen in a form, checked against the limits. */
export async function uploads(files: FormDataEntryValue[]): Promise<AttachmentIn[]> {
	const list = files.filter((f): f is File => typeof f === 'object' && 'arrayBuffer' in f && f.size > 0);
	if (list.length > MAX_FILES) throw new InputError(`Attach at most ${MAX_FILES} files.`);
	const total = list.reduce((n, f) => n + f.size, 0);
	if (total > MAX_UPLOAD) throw new InputError(`Attachments add up to ${(total / 1048576).toFixed(1)} MB; the limit is ${MAX_UPLOAD / 1048576} MB.`);
	return Promise.all(
		list.map(async (f) => ({ filename: f.name.slice(0, 200) || 'file', contentType: f.type || 'application/octet-stream', content: new Uint8Array(await f.arrayBuffer()) }))
	);
}

/** References chain for a message: earlier ids plus our conversation marker, within the 2 KB header limit. */
function referencesFor(token: string, prior: string[]) {
	const ids = [...new Set([...prior, threadRef(token)])];
	while (ids.join(' ').length > 1900 && ids.length > 2) ids.splice(1, 1);
	return ids.join(' ');
}

interface Outgoing {
	mailbox: Mailbox;
	to: Addr[];
	cc: Addr[];
	subject: string;
	text: string;
	html: string;
	headers: Record<string, string>;
	files: AttachmentIn[];
}

async function deliver(o: Outgoing): Promise<string> {
	const env = bindings();
	// Local development: the email binding is simulated, so show the content in the terminal too.
	if (dev) console.info(`\n[mail] from=${o.mailbox.send_from} to=${o.to.map(formatAddr).join(', ')} subject="${o.subject}"\n${o.text}\n`);
	if (!env?.EMAIL) {
		if (dev) return `<dev.${newToken()}@mail.finglobecoop.com>`;
		throw new InputError('Sending is not configured (EMAIL binding missing in wrangler.jsonc).');
	}
	try {
		const res = await env.EMAIL.send({
			from: { name: o.mailbox.name, email: o.mailbox.send_from },
			replyTo: o.mailbox.address,
			to: o.to.map((a) => (a.name ? { name: a.name, email: a.address } : a.address)),
			...(o.cc.length ? { cc: o.cc.map((a) => (a.name ? { name: a.name, email: a.address } : a.address)) } : {}),
			subject: o.subject,
			text: o.text,
			html: o.html,
			headers: o.headers,
			...(o.files.length
				? {
						attachments: o.files.map(
							(f): EmailAttachment => ({ disposition: 'attachment', filename: f.filename, type: f.contentType, content: f.content })
						)
					}
				: {})
		});
		const id = (res?.messageId ?? '').trim();
		return id && !id.startsWith('<') ? `<${id}>` : id;
	} catch (err) {
		console.error('[mail] send failed', err);
		throw new InputError(`The email could not be sent: ${err instanceof Error ? err.message : String(err)}`);
	}
}

const signed = (text: string, mailbox: Mailbox, staff: StaffSession) => {
	const sig = mailbox.signature.trim() || `${staff.name || 'The FinGlobe team'}\nFinGlobe Cooperative · ${mailbox.address}`;
	return `${text.trim()}\n\n${sig}`;
};

function wrapHtml(bodyHtml: string, quote?: { intro: string; text: string }) {
	const q = quote
		? `<p style="margin:16px 0 6px;color:#5A6275;font-size:13px">${escapeHtml(quote.intro)}</p><blockquote style="margin:0;padding:0 0 0 12px;border-left:3px solid #D5D9E2;color:#5A6275">${textToHtml(quote.text)}</blockquote>`
		: '';
	return `<!doctype html><html><body style="font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:1.55;color:#0E1B3D">${bodyHtml}${q}</body></html>`;
}

async function record(
	db: DB,
	thread: Pick<Thread, 'id'>,
	o: Outgoing,
	messageId: string,
	staff: StaffSession,
	refs: string,
	inReplyTo: string,
	bodyText: string
) {
	const res = await db
		.prepare(
			`INSERT INTO mail_messages (thread_id, direction, message_id, in_reply_to, refs, from_email, from_name, reply_to, to_list, cc_list, subject, body_text, body_html, staff_id, status, created_at)
			 VALUES (?, 'out', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'sent', ?)`
		)
		.bind(
			thread.id,
			messageId,
			inReplyTo,
			refs,
			o.mailbox.send_from,
			o.mailbox.name,
			o.mailbox.address,
			JSON.stringify(o.to),
			JSON.stringify(o.cc),
			o.subject,
			clampBytes(bodyText, 300_000),
			'',
			staff.staffId,
			nowIso()
		)
		.run();
	await storeAttachments(db, Number(res.meta.last_row_id), o.files);
}

/** Reply to the contact on a conversation. `close` files it as closed instead of waiting on them. */
export async function reply(
	db: DB,
	scope: Scope,
	staff: StaffSession,
	threadId: number,
	input: { body: string; cc: string; files: AttachmentIn[]; close: boolean }
) {
	const thread = await db.prepare('SELECT * FROM mail_threads WHERE id = ?').bind(threadId).first<Thread>();
	if (!thread) throw new InputError('Conversation not found.');
	if (!canWork(scope, thread)) throw new InputError('You can read this conversation but not reply to it.');
	const mailbox = await db.prepare('SELECT * FROM mailboxes WHERE id = ?').bind(thread.mailbox_id).first<Mailbox>();
	if (!mailbox) throw new InputError('Mailbox not found.');
	if (!input.body.trim()) throw new InputError('Write a reply first.');
	if (!thread.contact_email) throw new InputError('This conversation has no address to reply to.');

	const last = await db
		.prepare(`SELECT message_id, refs, from_name, from_email, body_text, sent_at, created_at FROM mail_messages WHERE thread_id = ? AND direction = 'in' ORDER BY id DESC LIMIT 1`)
		.bind(threadId)
		.first<{ message_id: string; refs: string; from_name: string; from_email: string; body_text: string; sent_at: string | null; created_at: string }>();
	const lastOut = last
		? null
		: await db
				.prepare(`SELECT message_id, refs FROM mail_messages WHERE thread_id = ? AND direction = 'out' AND message_id <> '' ORDER BY id DESC LIMIT 1`)
				.bind(threadId)
				.first<{ message_id: string; refs: string }>();
	const parent = last ?? lastOut;
	const inReplyTo = parent?.message_id ?? '';
	const refs = referencesFor(thread.token, parent ? [...messageIds(parent.refs), ...messageIds(parent.message_id)] : []);

	const subject = thread.subject ? (/^re:/i.test(thread.subject) ? thread.subject : `Re: ${baseSubject(thread.subject) || thread.subject}`) : 'Re: your email';
	const own = new Set([mailbox.address.toLowerCase(), mailbox.send_from.toLowerCase()]);
	const cc = parseAddressList(input.cc, 'Cc').filter((a) => !own.has(a.address) && a.address !== thread.contact_email.toLowerCase());
	const body = signed(input.body, mailbox, staff);
	let text = body;
	let quote: { intro: string; text: string } | undefined;
	if (last) {
		const when = new Date(last.sent_at ?? last.created_at).toUTCString().replace(' GMT', ' UTC');
		quote = { intro: `On ${when}, ${last.from_name ? `${last.from_name} <${last.from_email}>` : last.from_email} wrote:`, text: last.body_text.slice(0, 20_000) };
		text += `\n\n${quote.intro}\n${quote.text.split('\n').map((l) => `> ${l}`).join('\n')}`;
	}
	const o: Outgoing = {
		mailbox,
		to: [{ name: thread.contact_name, address: thread.contact_email }],
		cc,
		subject,
		text,
		html: wrapHtml(textToHtml(body), quote),
		headers: { ...(inReplyTo ? { 'In-Reply-To': inReplyTo } : {}), References: refs },
		files: input.files
	};
	const messageId = await deliver(o);
	await record(db, thread, o, messageId, staff, refs, inReplyTo, body);
	await db
		.prepare(
			`UPDATE mail_threads SET status = ?, unread = 0, message_count = message_count + 1, last_message_at = ?, last_direction = 'out', snippet = ?,
			 assigned_to = COALESCE(assigned_to, ?) WHERE id = ?`
		)
		.bind(input.close ? 'closed' : 'pending', nowIso(), snippetOf(input.body), staff.staffId, threadId)
		.run();
	return { threadId, to: thread.contact_email };
}

/** A new email from a mailbox, starting a conversation. */
export async function compose(
	db: DB,
	scope: Scope,
	staff: StaffSession,
	input: { mailboxId: number; to: string; cc: string; subject: string; body: string; files: AttachmentIn[]; memberId: number | null }
) {
	const mailbox = await db.prepare('SELECT * FROM mailboxes WHERE id = ? AND active = 1').bind(input.mailboxId).first<Mailbox>();
	if (!mailbox) throw new InputError('Choose a mailbox to send from.');
	if (!canSendFrom(scope, mailbox.id)) throw new InputError(`You can't send from ${mailbox.address}.`);
	const to = parseAddressList(input.to, 'To');
	if (!to.length) throw new InputError('Add at least one recipient.');
	if (to.length > 20) throw new InputError('Send to at most 20 people at once.');
	const cc = parseAddressList(input.cc, 'Cc');
	if (!input.subject.trim()) throw new InputError('Add a subject.');
	if (!input.body.trim()) throw new InputError('Write the email first.');

	const token = newToken();
	const refs = referencesFor(token, []);
	const body = signed(input.body, mailbox, staff);
	const o: Outgoing = { mailbox, to, cc, subject: input.subject.trim(), text: body, html: wrapHtml(textToHtml(body)), headers: { References: refs }, files: input.files };
	const messageId = await deliver(o);

	let memberId = input.memberId;
	if (!memberId) {
		const m = await db.prepare(`SELECT id FROM members WHERE email <> '' AND lower(email) = lower(?) LIMIT 1`).bind(to[0].address).first<{ id: number }>();
		memberId = m?.id ?? null;
	}
	const now = nowIso();
	// Send-only mailboxes don't get replies, so there is nothing to wait for.
	const status = mailbox.receives ? 'pending' : 'closed';
	const res = await db
		.prepare(
			`INSERT INTO mail_threads (mailbox_id, token, subject, contact_email, contact_name, member_id, status, assigned_to, unread, message_count, last_message_at, last_direction, snippet, created_at)
			 VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, 1, ?, 'out', ?, ?)`
		)
		.bind(mailbox.id, token, o.subject, to[0].address, to[0].name, memberId, status, staff.staffId, now, snippetOf(input.body), now)
		.run();
	const threadId = Number(res.meta.last_row_id);
	await record(db, { id: threadId }, o, messageId, staff, refs, '', body);
	return { threadId, to: to.map((a) => a.address).join(', ') };
}
