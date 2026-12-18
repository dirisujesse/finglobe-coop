/** Emails to staff about their mail: new conversations, replies on theirs, assignments. */
import { esc, layout, p, sendMail } from '@finglobe/shared/server/email.ts';
import type { DB } from '../db/index.ts';
import { BACK_OFFICE, type Mailbox, type Thread } from './common.ts';

interface Recipient {
	id: number;
	email: string;
	name: string;
}

/** Staff to tell about incoming mail: the assignee, or else those who asked to hear about the mailbox. */
export async function recipientsFor(db: DB, thread: Pick<Thread, 'assigned_to' | 'mailbox_id'>): Promise<Recipient[]> {
	if (thread.assigned_to) {
		const r = await db.prepare('SELECT id, email, name FROM staff WHERE id = ? AND active = 1').bind(thread.assigned_to).first<Recipient>();
		return r ? [r] : [];
	}
	const { results } = await db
		.prepare('SELECT s.id, s.email, s.name FROM mailbox_staff ms JOIN staff s ON s.id = ms.staff_id WHERE ms.mailbox_id = ? AND ms.notify = 1 AND s.active = 1')
		.bind(thread.mailbox_id)
		.all<Recipient>();
	return results;
}

/**
 * Content stays in the back office: notices name the sender and subject only, so members' details
 * don't spread to personal inboxes.
 */
export async function notifyIncoming(db: DB, mailbox: Mailbox, thread: Thread, from: string, isNew: boolean, except?: number) {
	const to = (await recipientsFor(db, thread)).filter((r) => r.id !== except);
	if (!to.length) return;
	const link = `${BACK_OFFICE}/mail/${thread.id}`;
	const what = isNew ? 'New email' : 'New reply';
	const subject = `[${mailbox.address}] ${what} from ${from}: ${thread.subject || '(no subject)'}`.slice(0, 250);
	await Promise.all(
		to.map((r) =>
			sendMail({
				to: r.email,
				subject,
				text: `${what} to ${mailbox.address} from ${from}.\n\nSubject: ${thread.subject || '(no subject)'}\n\nRead and reply in the back office: ${link}`,
				html: layout(
					`${what} to ${mailbox.address}`,
					p(`From <b>${esc(from)}</b>`) +
						p(`Subject: <b>${esc(thread.subject || '(no subject)')}</b>`) +
						p(`<a href="${link}" style="color:#1B3A8C;font-weight:bold">Read and reply in the back office →</a>`)
				)
			}).catch((err) => console.error('[mail] notice failed for', r.email, err))
		)
	);
}

export async function notifyAssigned(db: DB, threadId: number, assigneeId: number, by: { name: string; email: string }) {
	const r = await db
		.prepare(
			`SELECT s.email, t.subject, t.contact_email, t.contact_name, b.address FROM mail_threads t JOIN mailboxes b ON b.id = t.mailbox_id, staff s
			 WHERE t.id = ? AND s.id = ? AND s.active = 1`
		)
		.bind(threadId, assigneeId)
		.first<{ email: string; subject: string; contact_email: string; contact_name: string; address: string }>();
	if (!r) return;
	const link = `${BACK_OFFICE}/mail/${threadId}`;
	const who = by.name || by.email;
	const contact = r.contact_name ? `${r.contact_name} <${r.contact_email}>` : r.contact_email;
	await sendMail({
		to: r.email,
		subject: `[${r.address}] ${who} assigned you: ${r.subject || '(no subject)'}`.slice(0, 250),
		text: `${who} assigned you a conversation in ${r.address} with ${contact}.\n\nSubject: ${r.subject || '(no subject)'}\n\nOpen it: ${link}`,
		html: layout(
			'A conversation was assigned to you',
			p(`${esc(who)} assigned you a conversation in <b>${esc(r.address)}</b> with <b>${esc(contact)}</b>.`) +
				p(`Subject: <b>${esc(r.subject || '(no subject)')}</b>`) +
				p(`<a href="${link}" style="color:#1B3A8C;font-weight:bold">Open the conversation →</a>`)
		)
	}).catch((err) => console.error('[mail] assignment notice failed', err));
}
