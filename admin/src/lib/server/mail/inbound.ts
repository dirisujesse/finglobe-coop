/** Incoming mail from Email Routing (via worker/mail-entry.js → /internal/mail-inbound). */
import PostalMime, { type Address } from 'postal-mime';
import { SITE } from '@finglobe/shared/site.ts';
import { nowIso, type DB } from '../db/index.ts';
import { storeAttachments } from './attachments.ts';
import {
	clampBytes,
	EMAIL_RE,
	htmlToText,
	messageIds,
	newToken,
	snippetOf,
	tokenFromRefs,
	type Addr,
	type Mailbox,
	type Thread
} from './common.ts';
import { notifyIncoming } from './notify.ts';

export interface InboundResult {
	/** Bounce the message with this reason. */
	reject?: string;
	/** Also forward a copy to these (verified) addresses. */
	forward?: string[];
	/** For logs and tests. */
	threadId?: number;
	duplicate?: boolean;
}

const flatten = (list: Address[] | Address | undefined): Addr[] =>
	[list ?? []]
		.flat()
		.flatMap((a) => (a.group ? a.group : [a]))
		.filter((a): a is { name: string; address: string } => Boolean(a.address))
		.map((a) => ({ name: a.name ?? '', address: a.address.toLowerCase() }));

/** info+anything@finglobecoop.com → info@finglobecoop.com */
const baseAddress = (addr: string) => addr.trim().toLowerCase().replace(/^([^+@]+)\+[^@]*@/, '$1@');

function authSummary(headers: { key: string; value: string }[]) {
	const h = headers.find((x) => x.key === 'authentication-results') ?? headers.find((x) => x.key === 'arc-authentication-results');
	if (!h) return '';
	const verdicts = ['spf', 'dkim', 'dmarc'].map((k) => {
		const m = h.value.match(new RegExp(`\\b${k}=(\\w+)`, 'i'));
		return m ? `${k}=${m[1].toLowerCase()}` : '';
	});
	return verdicts.filter(Boolean).join(' ');
}

export async function receive(db: DB, raw: ArrayBuffer, envelope: { from: string; to: string }): Promise<InboundResult> {
	const rcpt = baseAddress(envelope.to);
	const mailbox = await db.prepare('SELECT * FROM mailboxes WHERE address = ?').bind(rcpt).first<Mailbox>();
	if (!mailbox) return { reject: `There is no mailbox ${rcpt} here. Please write to ${SITE.email}.` };
	if (!mailbox.active || !mailbox.receives) return { reject: `${mailbox.address} does not accept email. Please write to ${SITE.email}.` };

	const mail = await PostalMime.parse(raw, { attachmentEncoding: 'arraybuffer' });
	const messageId = (mail.messageId ?? '').trim().slice(0, 500);

	// Email Routing retries after a temporary failure: don't store the same message twice.
	if (messageId) {
		const dup = await db
			.prepare('SELECT m.thread_id FROM mail_messages m JOIN mail_threads t ON t.id = m.thread_id WHERE m.message_id = ? AND t.mailbox_id = ? AND m.direction = ? LIMIT 1')
			.bind(messageId, mailbox.id, 'in')
			.first<{ thread_id: number }>();
		if (dup) return { threadId: dup.thread_id, duplicate: true };
	}

	const from = flatten(mail.from)[0] ?? { name: '', address: envelope.from.toLowerCase() };
	const replyTo = flatten(mail.replyTo)[0];
	const contact = replyTo && EMAIL_RE.test(replyTo.address) ? replyTo : from;
	const subject = (mail.subject ?? '').replace(/\s+/g, ' ').trim().slice(0, 300);
	let text = mail.text ?? '';
	if (!text.trim() && mail.html) text = htmlToText(mail.html);
	text = clampBytes(text, 300_000);
	const html = clampBytes(mail.html ?? '', 1_500_000);
	const refs = [...messageIds(mail.references), ...messageIds(mail.inReplyTo)];
	const now = nowIso();
	let sentAt: string | null = null;
	if (mail.date && !Number.isNaN(Date.parse(mail.date))) sentAt = new Date(mail.date).toISOString();

	// Which conversation does it belong to? Our marker in References first, then any message it replies to.
	let thread: Thread | null = null;
	const token = tokenFromRefs(refs);
	if (token) thread = await db.prepare('SELECT * FROM mail_threads WHERE token = ? AND mailbox_id = ?').bind(token, mailbox.id).first<Thread>();
	const ids = [...new Set(refs)].slice(-30);
	if (!thread && ids.length) {
		thread = await db
			.prepare(
				`SELECT t.* FROM mail_messages m JOIN mail_threads t ON t.id = m.thread_id
				 WHERE t.mailbox_id = ? AND m.message_id IN (${ids.map(() => '?').join(', ')}) ORDER BY m.id DESC LIMIT 1`
			)
			.bind(mailbox.id, ...ids)
			.first<Thread>();
	}

	const blocked = await db.prepare('SELECT 1 AS x FROM mail_blocked WHERE email = ?').bind(from.address).first();
	const snippet = snippetOf(text) || (mail.attachments.length ? `${mail.attachments.length} attachment(s)` : '');
	const isNew = !thread;

	if (thread) {
		// A reply reopens the conversation (spam stays spam).
		const status = thread.status === 'spam' || blocked ? 'spam' : 'open';
		await db
			.prepare(
				`UPDATE mail_threads SET status = ?, unread = 1, message_count = message_count + 1, last_message_at = ?, last_direction = 'in', snippet = ? WHERE id = ?`
			)
			.bind(status, now, snippet, thread.id)
			.run();
		thread = { ...thread, status, unread: 1, last_message_at: now, snippet };
	} else {
		const member = await db
			.prepare(`SELECT id FROM members WHERE email <> '' AND lower(email) = lower(?) ORDER BY status = 'active' DESC, id LIMIT 1`)
			.bind(contact.address)
			.first<{ id: number }>();
		const assignee = mailbox.default_assignee
			? await db.prepare('SELECT id FROM staff WHERE id = ? AND active = 1').bind(mailbox.default_assignee).first<{ id: number }>()
			: null;
		const res = await db
			.prepare(
				`INSERT INTO mail_threads (mailbox_id, token, subject, contact_email, contact_name, member_id, status, assigned_to, unread, message_count, last_message_at, last_direction, snippet, created_at)
				 VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, 1, ?, 'in', ?, ?)`
			)
			.bind(mailbox.id, newToken(), subject, contact.address, contact.name.slice(0, 200), member?.id ?? null, blocked ? 'spam' : 'open', assignee?.id ?? null, now, snippet, now)
			.run();
		thread = await db.prepare('SELECT * FROM mail_threads WHERE id = ?').bind(Number(res.meta.last_row_id)).first<Thread>();
		if (!thread) throw new Error('Conversation was not saved');
	}

	const msg = await db
		.prepare(
			`INSERT INTO mail_messages (thread_id, direction, message_id, in_reply_to, refs, from_email, from_name, reply_to, to_list, cc_list, subject, body_text, body_html, status, auth, size, sent_at, created_at)
			 VALUES (?, 'in', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'received', ?, ?, ?, ?)`
		)
		.bind(
			thread.id,
			messageId,
			(mail.inReplyTo ?? '').slice(0, 500),
			clampBytes(ids.join(' '), 4000),
			from.address,
			from.name.slice(0, 200),
			replyTo?.address ?? '',
			JSON.stringify(flatten(mail.to).slice(0, 50)),
			JSON.stringify(flatten(mail.cc).slice(0, 50)),
			subject,
			text,
			html,
			authSummary(mail.headers),
			raw.byteLength,
			sentAt,
			now
		)
		.run();

	await storeAttachments(
		db,
		Number(msg.meta.last_row_id),
		mail.attachments.map((a, i) => {
			const content = typeof a.content === 'string' ? new TextEncoder().encode(a.content) : new Uint8Array(a.content);
			const contentId = (a.contentId ?? '').replace(/^<|>$/g, '');
			return {
				filename: a.filename || `attachment-${i + 1}`,
				contentType: a.mimeType,
				content,
				contentId,
				inline: Boolean(contentId && (a.related || a.disposition === 'inline'))
			};
		})
	);

	if (thread.status !== 'spam') await notifyIncoming(db, mailbox, thread, from.name ? `${from.name} <${from.address}>` : from.address, isNew);

	const forward = thread.status === 'spam' ? [] : mailbox.forward_to.split(/[,\s]+/).map((s) => s.trim().toLowerCase()).filter((s) => EMAIL_RE.test(s));
	return { threadId: thread.id, forward };
}
