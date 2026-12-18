/** Conversations: lists, one conversation, and the things staff do to it. */
import { InputError } from '../backoffice/forms.ts';
import { nowIso, type DB } from '../db/index.ts';
import type { StaffSession } from '../auth/session.ts';
import { attachmentsFor, type AttachmentRow } from './attachments.ts';
import { canSee, canWork, like, scopeWhere, STATUSES, type Addr, type Mailbox, type Scope, type Status, type Thread } from './common.ts';
import { notifyAssigned } from './notify.ts';

export interface ThreadRow extends Thread {
	mailbox_address: string;
	mailbox_name: string;
	assignee_name: string | null;
	assignee_email: string | null;
}

export interface ListFilter {
	status: Status | 'all';
	mailbox: number | null;
	/** 'me', 'none', a staff id, or '' for anyone */
	assignee: string;
	q: string;
	page: number;
}

export const PAGE = 50;

function filterWhere(scope: Scope, f: Omit<ListFilter, 'status' | 'page'>): [string[], unknown[]] {
	const [scopeSql, binds] = scopeWhere(scope);
	const where = [scopeSql];
	const values = [...binds];
	if (f.mailbox) {
		where.push('t.mailbox_id = ?');
		values.push(f.mailbox);
	}
	if (f.assignee === 'me') {
		where.push('t.assigned_to = ?');
		values.push(scope.staffId);
	} else if (f.assignee === 'none') where.push('t.assigned_to IS NULL');
	else if (/^\d+$/.test(f.assignee)) {
		where.push('t.assigned_to = ?');
		values.push(Number(f.assignee));
	}
	if (f.q) {
		const q = like(f.q);
		where.push(
			`(t.subject LIKE ? ESCAPE '\\' OR t.contact_email LIKE ? ESCAPE '\\' OR t.contact_name LIKE ? ESCAPE '\\'
			  OR EXISTS (SELECT 1 FROM mail_messages m WHERE m.thread_id = t.id AND m.body_text LIKE ? ESCAPE '\\'))`
		);
		values.push(q, q, q, q);
	}
	return [where, values];
}

export async function listThreads(db: DB, scope: Scope, f: ListFilter) {
	const [where, values] = filterWhere(scope, f);
	if (f.status !== 'all') {
		where.push('t.status = ?');
		values.push(f.status);
	} else where.push(`t.status <> 'spam'`);
	const { results } = await db
		.prepare(
			`SELECT t.*, b.address AS mailbox_address, b.name AS mailbox_name, s.name AS assignee_name, s.email AS assignee_email
			 FROM mail_threads t JOIN mailboxes b ON b.id = t.mailbox_id LEFT JOIN staff s ON s.id = t.assigned_to
			 WHERE ${where.join(' AND ')} ORDER BY t.last_message_at DESC, t.id DESC LIMIT ? OFFSET ?`
		)
		.bind(...values, PAGE + 1, (f.page - 1) * PAGE)
		.all<ThreadRow>();
	return { threads: results.slice(0, PAGE), more: results.length > PAGE };
}

/** Conversations per status, for the tabs. */
export async function statusCounts(db: DB, scope: Scope, f: Omit<ListFilter, 'status' | 'page'>) {
	const [where, values] = filterWhere(scope, f);
	const { results } = await db
		.prepare(`SELECT t.status, COUNT(*) AS n FROM mail_threads t WHERE ${where.join(' AND ')} GROUP BY t.status`)
		.bind(...values)
		.all<{ status: Status; n: number }>();
	const counts = Object.fromEntries(STATUSES.map((s) => [s, 0])) as Record<Status, number>;
	for (const r of results) counts[r.status] = r.n;
	return counts;
}

/** Open conversations that need someone: unassigned in my mailboxes, or assigned to me. */
export async function needsAttention(db: DB, scope: Scope) {
	const [scopeSql, binds] = scopeWhere(scope);
	const r = await db
		.prepare(`SELECT COUNT(*) AS n FROM mail_threads t WHERE ${scopeSql} AND t.status = 'open' AND (t.assigned_to IS NULL OR t.assigned_to = ?)`)
		.bind(...binds, scope.staffId)
		.first<{ n: number }>();
	return r?.n ?? 0;
}

/** Mailboxes this person can see (all active ones for administrators). */
export async function visibleMailboxes(db: DB, scope: Scope) {
	const sql = scope.all
		? 'SELECT * FROM mailboxes ORDER BY active DESC, receives DESC, address'
		: `SELECT * FROM mailboxes WHERE id IN (${scope.boxes.map(() => '?').join(', ') || 'NULL'}) ORDER BY active DESC, receives DESC, address`;
	const { results } = await db.prepare(sql).bind(...(scope.all ? [] : scope.boxes)).all<Mailbox>();
	return results;
}

/** Staff a conversation can be assigned to (those who can reply). */
export async function assignableStaff(db: DB) {
	const { results } = await db
		.prepare(`SELECT id, name, email, role FROM staff WHERE active = 1 AND role IN ('admin', 'officer') ORDER BY name COLLATE NOCASE, email`)
		.all<{ id: number; name: string; email: string; role: string }>();
	return results;
}

export interface MessageRow {
	id: number;
	thread_id: number;
	direction: 'in' | 'out' | 'note';
	message_id: string;
	from_email: string;
	from_name: string;
	reply_to: string;
	to_list: string;
	cc_list: string;
	subject: string;
	body_text: string;
	has_html: number;
	staff_id: number | null;
	staff_name: string | null;
	staff_email: string | null;
	status: string;
	error: string;
	auth: string;
	size: number;
	sent_at: string | null;
	created_at: string;
}

export async function getThread(db: DB, scope: Scope, id: number) {
	const thread = await db
		.prepare(
			`SELECT t.*, b.address AS mailbox_address, b.name AS mailbox_name, s.name AS assignee_name, s.email AS assignee_email
			 FROM mail_threads t JOIN mailboxes b ON b.id = t.mailbox_id LEFT JOIN staff s ON s.id = t.assigned_to WHERE t.id = ?`
		)
		.bind(id)
		.first<ThreadRow>();
	if (!thread || !canSee(scope, thread)) return null;
	const { results } = await db
		.prepare(
			`SELECT m.id, m.thread_id, m.direction, m.message_id, m.from_email, m.from_name, m.reply_to, m.to_list, m.cc_list, m.subject, m.body_text,
			        (m.body_html <> '') AS has_html, m.staff_id, s.name AS staff_name, s.email AS staff_email, m.status, m.error, m.auth, m.size, m.sent_at, m.created_at
			 FROM mail_messages m LEFT JOIN staff s ON s.id = m.staff_id WHERE m.thread_id = ? ORDER BY m.id`
		)
		.bind(id)
		.all<MessageRow>();
	const atts = await attachmentsFor(db, results.map((m) => m.id));
	const byMsg = new Map<number, AttachmentRow[]>();
	for (const a of atts) byMsg.set(a.message_id, [...(byMsg.get(a.message_id) ?? []), a]);
	const member = thread.member_id
		? await db.prepare('SELECT id, member_no, first_name, surname, category, status FROM members WHERE id = ?').bind(thread.member_id).first<{
				id: number;
				member_no: string;
				first_name: string;
				surname: string;
				category: string;
				status: string;
			}>()
		: null;
	const blocked = Boolean(await db.prepare('SELECT 1 AS x FROM mail_blocked WHERE email = ?').bind(thread.contact_email).first());
	const [scopeSql, binds] = scopeWhere(scope);
	const others = thread.contact_email
		? (
				await db
					.prepare(
						`SELECT t.id, t.subject, t.status, t.last_message_at FROM mail_threads t
						 WHERE ${scopeSql} AND lower(t.contact_email) = lower(?) AND t.id <> ? ORDER BY t.last_message_at DESC LIMIT 10`
					)
					.bind(...binds, thread.contact_email, id)
					.all<{ id: number; subject: string; status: string; last_message_at: string }>()
			).results
		: [];
	return {
		thread,
		member,
		blocked,
		others,
		messages: results.map((m) => ({
			...m,
			to: JSON.parse(m.to_list || '[]') as Addr[],
			cc: JSON.parse(m.cc_list || '[]') as Addr[],
			attachments: (byMsg.get(m.id) ?? []).filter((a) => !a.inline || !m.has_html)
		}))
	};
}

/** Opening a conversation marks it read. */
export const markRead = (db: DB, id: number) => db.prepare('UPDATE mail_threads SET unread = 0 WHERE id = ? AND unread = 1').bind(id).run();

async function workable(db: DB, scope: Scope, id: number) {
	const t = await db.prepare('SELECT * FROM mail_threads WHERE id = ?').bind(id).first<Thread>();
	if (!t || !canSee(scope, t)) throw new InputError('Conversation not found.');
	if (!canWork(scope, t)) throw new InputError('You can read this conversation but not change it.');
	return t;
}

export async function setStatus(db: DB, scope: Scope, id: number, status: string) {
	if (!(STATUSES as readonly string[]).includes(status)) throw new InputError('Unknown status.');
	const t = await workable(db, scope, id);
	await db.prepare('UPDATE mail_threads SET status = ? WHERE id = ?').bind(status, id).run();
	return { from: t.status, to: status };
}

export async function assign(db: DB, scope: Scope, staff: StaffSession, id: number, assignee: number | null) {
	const t = await workable(db, scope, id);
	if (assignee) {
		const ok = await db.prepare(`SELECT id FROM staff WHERE id = ? AND active = 1 AND role IN ('admin', 'officer')`).bind(assignee).first();
		if (!ok) throw new InputError('Choose a staff member who can reply to email.');
	}
	if (t.assigned_to === assignee) return { assignee };
	await db.prepare('UPDATE mail_threads SET assigned_to = ? WHERE id = ?').bind(assignee, id).run();
	if (assignee && assignee !== staff.staffId) await notifyAssigned(db, id, assignee, staff);
	return { assignee };
}

export async function addNote(db: DB, scope: Scope, staff: StaffSession, id: number, text: string) {
	await workable(db, scope, id);
	if (!text.trim()) throw new InputError('Write the note first.');
	await db
		.prepare(`INSERT INTO mail_messages (thread_id, direction, from_email, from_name, body_text, staff_id, status, created_at) VALUES (?, 'note', ?, ?, ?, ?, 'sent', ?)`)
		.bind(id, staff.email, staff.name, text.trim(), staff.staffId, nowIso())
		.run();
	return {};
}

/** Spam: optionally also send this sender's future mail straight to Spam. */
export async function markSpam(db: DB, scope: Scope, staff: StaffSession, id: number, block: boolean) {
	const t = await workable(db, scope, id);
	await db.prepare(`UPDATE mail_threads SET status = 'spam', unread = 0 WHERE id = ?`).bind(id).run();
	if (block && t.contact_email)
		await db.prepare('INSERT INTO mail_blocked (email, created_by) VALUES (?, ?) ON CONFLICT (email) DO NOTHING').bind(t.contact_email, staff.staffId).run();
	return { blocked: block ? t.contact_email : '' };
}

export async function unblock(db: DB, scope: Scope, id: number) {
	const t = await workable(db, scope, id);
	await db.prepare('DELETE FROM mail_blocked WHERE email = ?').bind(t.contact_email).run();
	if (t.status === 'spam') await db.prepare(`UPDATE mail_threads SET status = 'open' WHERE id = ?`).bind(id).run();
	return { unblocked: t.contact_email };
}

export async function linkMember(db: DB, scope: Scope, id: number, memberNo: string) {
	await workable(db, scope, id);
	if (!memberNo) {
		await db.prepare('UPDATE mail_threads SET member_id = NULL WHERE id = ?').bind(id).run();
		return { member: '' };
	}
	const m = await db.prepare('SELECT id, member_no FROM members WHERE member_no = ? COLLATE NOCASE').bind(memberNo.trim()).first<{ id: number; member_no: string }>();
	if (!m) throw new InputError(`No member with number ${memberNo}.`);
	await db.prepare('UPDATE mail_threads SET member_id = ? WHERE id = ?').bind(m.id, id).run();
	return { member: m.member_no };
}

/** A member's email conversations, for their page. */
export async function memberThreads(db: DB, scope: Scope, memberId: number, email: string) {
	const [scopeSql, binds] = scopeWhere(scope);
	const { results } = await db
		.prepare(
			`SELECT t.id, t.subject, t.status, t.last_message_at, t.last_direction, b.address AS mailbox_address FROM mail_threads t JOIN mailboxes b ON b.id = t.mailbox_id
			 WHERE ${scopeSql} AND t.status <> 'spam' AND (t.member_id = ? OR (? <> '' AND lower(t.contact_email) = lower(?))) ORDER BY t.last_message_at DESC LIMIT 10`
		)
		.bind(...binds, memberId, email, email)
		.all<{ id: number; subject: string; status: string; last_message_at: string; last_direction: string; mailbox_address: string }>();
	return results;
}
