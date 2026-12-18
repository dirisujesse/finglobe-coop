/** Shared mailboxes: types, access rules and small helpers used by incoming and outgoing mail. */
import type { DB } from '../db/index.ts';
import { InputError } from '../backoffice/forms.ts';
import type { Role, StaffSession } from '../auth/session.ts';

export const BACK_OFFICE = 'https://admin.finglobecoop.com';

export interface Mailbox {
	id: number;
	address: string;
	name: string;
	purpose: string;
	receives: number;
	send_from: string;
	signature: string;
	forward_to: string;
	default_assignee: number | null;
	active: number;
	created_at: string;
}

export interface Thread {
	id: number;
	mailbox_id: number;
	token: string;
	subject: string;
	contact_email: string;
	contact_name: string;
	member_id: number | null;
	status: 'open' | 'pending' | 'closed' | 'spam';
	assigned_to: number | null;
	unread: number;
	message_count: number;
	last_message_at: string;
	last_direction: 'in' | 'out' | 'note';
	snippet: string;
	created_at: string;
}

export interface Addr {
	name: string;
	address: string;
}

export const STATUSES = ['open', 'pending', 'closed', 'spam'] as const;
export type Status = (typeof STATUSES)[number];

// ---------------------------------------------------------------------------
// Who sees what. Administrators see every mailbox. Everyone else sees the mailboxes they have been
// given (Mail → Mailboxes) plus any conversation assigned to them. Viewers read; officers and
// administrators reply, assign and close.

const RANK: Record<Role, number> = { viewer: 0, officer: 1, admin: 2 };

export interface Scope {
	staffId: number;
	role: Role;
	all: boolean;
	boxes: number[];
}

export async function scopeOf(db: DB, staff: StaffSession): Promise<Scope> {
	if (staff.role === 'admin') return { staffId: staff.staffId, role: staff.role, all: true, boxes: [] };
	const { results } = await db.prepare('SELECT mailbox_id FROM mailbox_staff WHERE staff_id = ?').bind(staff.staffId).all<{ mailbox_id: number }>();
	return { staffId: staff.staffId, role: staff.role, all: false, boxes: results.map((r) => r.mailbox_id) };
}

/** SQL condition (and its values) limiting mail_threads `alias` to what this person may see. */
export function scopeWhere(scope: Scope, alias = 't'): [string, unknown[]] {
	if (scope.all) return ['1 = 1', []];
	if (!scope.boxes.length) return [`${alias}.assigned_to = ?`, [scope.staffId]];
	return [`(${alias}.mailbox_id IN (${scope.boxes.map(() => '?').join(', ')}) OR ${alias}.assigned_to = ?)`, [...scope.boxes, scope.staffId]];
}

export const canSee = (scope: Scope, t: Pick<Thread, 'mailbox_id' | 'assigned_to'>) =>
	scope.all || scope.boxes.includes(t.mailbox_id) || t.assigned_to === scope.staffId;

/** Reply, add notes, assign and change status. */
export const canWork = (scope: Scope, t: Pick<Thread, 'mailbox_id' | 'assigned_to'>) => RANK[scope.role] >= RANK.officer && canSee(scope, t);

/** Start new conversations from this mailbox. */
export const canSendFrom = (scope: Scope, mailboxId: number) => RANK[scope.role] >= RANK.officer && (scope.all || scope.boxes.includes(mailboxId));

// ---------------------------------------------------------------------------
// Helpers

export const EMAIL_RE = /^[^\s@<>()[\],;:"]+@[^\s@<>()[\],;:"]+\.[a-z]{2,}$/i;

/** "a@x.com, Bob <b@y.com>" → addresses; throws on anything that isn't one. */
export function parseAddressList(input: string, label: string): Addr[] {
	const out: Addr[] = [];
	for (const part of input.split(/[,;\n]/).map((s) => s.trim()).filter(Boolean)) {
		const m = part.match(/^(?:"?([^"<]*)"?\s*)?<([^<>]+)>$/);
		const address = (m ? m[2] : part).trim().toLowerCase();
		if (!EMAIL_RE.test(address)) throw new InputError(`${label}: “${part}” is not an email address.`);
		if (!out.some((a) => a.address === address)) out.push({ name: (m?.[1] ?? '').trim(), address });
	}
	return out;
}

export const formatAddr = (a: Addr) => (a.name ? `${a.name} <${a.address}>` : a.address);

/** Cuts a string to at most `max` UTF-8 bytes (D1 rows are limited to 2 MB). */
export function clampBytes(s: string, max: number) {
	const bytes = new TextEncoder().encode(s);
	if (bytes.length <= max) return s;
	return new TextDecoder().decode(bytes.subarray(0, max)).replace(/\uFFFD+$/, '');
}

const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };

/** Rough plain text of an HTML email, for previews and search. */
export function htmlToText(html: string) {
	return html
		.replace(/<(style|script|head|title)[\s\S]*?<\/\1>/gi, '')
		.replace(/<br\s*\/?>/gi, '\n')
		.replace(/<\/(p|div|tr|li|h[1-6]|blockquote|table)>/gi, '\n')
		.replace(/<[^>]+>/g, '')
		.replace(/&(#\d+|#x[\da-f]+|\w+);/gi, (all, e: string) => {
			if (e[0] === '#') {
				const n = e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
				return Number.isFinite(n) && n > 0 && n < 0x110000 ? String.fromCodePoint(n) : '';
			}
			return ENTITIES[e.toLowerCase()] ?? all;
		})
		.replace(/[ \t\r]+\n/g, '\n')
		.replace(/\n{3,}/g, '\n\n')
		.trim();
}

/** First words of the new text in a message (quoted history left out). */
export function snippetOf(text: string) {
	const lines: string[] = [];
	for (const line of text.split('\n')) {
		if (/^\s*>/.test(line)) continue;
		if (/^On .{6,200} wrote:\s*$/.test(line.trim()) || /^-{2,}\s*Original Message/i.test(line.trim())) break;
		lines.push(line);
	}
	return lines.join(' ').replace(/\s+/g, ' ').trim().slice(0, 180);
}

/** "RE: Fwd: Hello" → "Hello". */
export const baseSubject = (s: string) => s.replace(/^\s*((re|fwd?|aw|wg)\s*(\[\d+\])?\s*:\s*)+/i, '').trim();

/** All <message-id> tokens in a header value. */
export const messageIds = (s: string | undefined | null) => (s ? (s.match(/<[^<>\s]+>/g) ?? []) : []);

/** Our marker, carried in the References header of everything we send, so replies find their conversation. */
export const threadRef = (token: string) => `<t.${token}@finglobecoop.com>`;
export const tokenFromRefs = (ids: string[]) => {
	for (const id of ids) {
		const m = id.match(/^<t\.([\w-]{8,64})@finglobecoop\.com>$/i);
		if (m) return m[1];
	}
	return null;
};

export const newToken = () => crypto.randomUUID().replace(/-/g, '').slice(0, 20);

export const escapeHtml = (s: string) =>
	s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

/** Plain text (what staff type) → simple email HTML with links. */
export function textToHtml(text: string) {
	return escapeHtml(text)
		.replace(/\bhttps?:\/\/[^\s<]+[^\s<.,;:!?)\]'"]/g, (u) => `<a href="${u}">${u}</a>`)
		.split(/\n{2,}/)
		.map((para) => `<p style="margin:0 0 12px">${para.replace(/\n/g, '<br>')}</p>`)
		.join('');
}

export const like = (q: string) => `%${q.replace(/[\\%_]/g, (c) => '\\' + c)}%`;
