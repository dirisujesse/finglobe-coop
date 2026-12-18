/** Setting up mailboxes and who works in them (administrators). */
import { InputError, type Form } from '../backoffice/forms.ts';
import type { DB } from '../db/index.ts';
import { EMAIL_RE, type Mailbox } from './common.ts';

export async function mailboxesWithStats(db: DB) {
	const { results } = await db
		.prepare(
			`SELECT b.*,
				(SELECT COUNT(*) FROM mail_threads t WHERE t.mailbox_id = b.id AND t.status = 'open') AS open,
				(SELECT MAX(m.created_at) FROM mail_messages m JOIN mail_threads t ON t.id = m.thread_id WHERE t.mailbox_id = b.id AND m.direction = 'in') AS last_in,
				(SELECT COUNT(*) FROM mailbox_staff ms JOIN staff s ON s.id = ms.staff_id WHERE ms.mailbox_id = b.id AND s.active = 1) AS staff
			 FROM mailboxes b ORDER BY b.active DESC, b.receives DESC, b.address`
		)
		.all<Mailbox & { open: number; last_in: string | null; staff: number }>();
	return results;
}

export async function mailboxAccess(db: DB, mailboxId: number) {
	const { results } = await db
		.prepare(
			`SELECT s.id, s.name, s.email, s.role, s.active, ms.staff_id IS NOT NULL AS member, COALESCE(ms.notify, 1) AS notify
			 FROM staff s LEFT JOIN mailbox_staff ms ON ms.staff_id = s.id AND ms.mailbox_id = ?
			 WHERE s.active = 1 ORDER BY s.name COLLATE NOCASE, s.email`
		)
		.bind(mailboxId)
		.all<{ id: number; name: string; email: string; role: string; active: number; member: number; notify: number }>();
	return results;
}

const email = (v: string, label: string) => {
	const s = v.trim().toLowerCase();
	if (!EMAIL_RE.test(s)) throw new InputError(`${label} must be an email address.`);
	return s;
};

/** Creates (no id) or updates a mailbox from the form. Returns its id. */
export async function saveMailbox(db: DB, id: number | null, form: Form) {
	const address = email(form.required('address', 'Address', 200), 'Address');
	const name = form.required('name', 'Display name', 120);
	const receives = form.bool('receives') ? 1 : 0;
	const sendFrom = email(form.required('send_from', 'Send from', 200), 'Send from');
	const forwards = form
		.str('forward_to', 400)
		.split(/[,\s]+/)
		.filter(Boolean)
		.map((s) => email(s, 'Forward a copy to'));
	if (forwards.length > 3) throw new InputError('Forward copies to at most 3 addresses.');
	const assignee = Number(form.str('default_assignee', 12)) || null;
	if (assignee) {
		const ok = await db.prepare(`SELECT 1 AS x FROM staff WHERE id = ? AND active = 1 AND role IN ('admin', 'officer')`).bind(assignee).first();
		if (!ok) throw new InputError('New conversations can only be assigned to an officer or administrator.');
	}
	const values = [address, name, form.str('purpose', 300), receives, sendFrom, form.str('signature', 1000), forwards.join(', '), assignee, form.bool('active') ? 1 : 0];
	const clash = await db.prepare('SELECT id FROM mailboxes WHERE address = ? AND id <> ?').bind(address, id ?? 0).first();
	if (clash) throw new InputError(`There is already a mailbox for ${address}.`);
	if (id) {
		await db
			.prepare('UPDATE mailboxes SET address = ?, name = ?, purpose = ?, receives = ?, send_from = ?, signature = ?, forward_to = ?, default_assignee = ?, active = ? WHERE id = ?')
			.bind(...values, id)
			.run();
		return id;
	}
	const res = await db
		.prepare('INSERT INTO mailboxes (address, name, purpose, receives, send_from, signature, forward_to, default_assignee, active) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)')
		.bind(...values)
		.run();
	return Number(res.meta.last_row_id);
}

/** Replaces who has access to a mailbox, and who is told about new conversations. */
export async function saveAccess(db: DB, mailboxId: number, form: Form) {
	const { results } = await db.prepare('SELECT id FROM staff WHERE active = 1').all<{ id: number }>();
	const valid = new Set(results.map((r) => r.id));
	const members = new Set(form.all('staff', 12).map(Number).filter((n) => valid.has(n)));
	const notify = new Set(form.all('notify', 12).map(Number).filter(Boolean));
	const stmts = [db.prepare('DELETE FROM mailbox_staff WHERE mailbox_id = ?').bind(mailboxId)];
	for (const s of members) stmts.push(db.prepare('INSERT INTO mailbox_staff (mailbox_id, staff_id, notify) VALUES (?, ?, ?)').bind(mailboxId, s, notify.has(s) ? 1 : 0));
	await db.batch(stmts);
	return { staff: members.size };
}
