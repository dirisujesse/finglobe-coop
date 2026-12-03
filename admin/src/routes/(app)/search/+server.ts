import { json } from '@sveltejs/kit';
import { getDb } from '#lib/server/db/index.ts';
import { requireRole } from '#lib/server/auth/guard.ts';
import type { RequestHandler } from './$types';

export interface SearchHit {
	kind: 'member' | 'application' | 'voucher';
	href: string;
	title: string;
	sub: string;
}

/** Quick search across members, applications and vouchers for the top bar. */
export const GET: RequestHandler = async ({ url, locals }) => {
	requireRole(locals, 'viewer');
	const q = (url.searchParams.get('q') ?? '').trim().slice(0, 60);
	if (q.length < 2) return json([]);
	const db = await getDb();
	const like = `%${q}%`;
	const hits: SearchHit[] = [];

	const { results: members } = await db
		.prepare(
			`SELECT id, member_no, first_name, other_names, surname, category, phone, status FROM members
			 WHERE first_name || ' ' || surname LIKE ?1 OR surname || ' ' || first_name LIKE ?1 OR member_no LIKE ?1 OR phone LIKE ?1 OR email LIKE ?1
			 ORDER BY surname, first_name LIMIT 6`
		)
		.bind(like)
		.all<{ id: number; member_no: string; first_name: string; other_names: string; surname: string; category: string; phone: string; status: string }>();
	for (const m of members) {
		hits.push({ kind: 'member', href: `/members/${m.id}`, title: `${m.first_name} ${m.surname}`, sub: `${m.member_no} · ${m.category}${m.status !== 'active' ? ` · ${m.status}` : ''}` });
	}

	const { results: apps } = await db
		.prepare("SELECT ref, full_name, category, status FROM applications WHERE full_name LIKE ?1 OR ref LIKE ?1 OR email LIKE ?1 OR phone LIKE ?1 ORDER BY created_at DESC LIMIT 4")
		.bind(like)
		.all<{ ref: string; full_name: string; category: string; status: string }>();
	for (const a of apps) hits.push({ kind: 'application', href: `/applications/${a.ref}`, title: a.full_name, sub: `${a.ref} · ${a.category} · ${a.status}` });

	const voucher = q.replace(/^#/, '');
	if (/^\d{1,9}$/.test(voucher)) {
		const v = await db.prepare('SELECT id, type, entry_date FROM journal_entries WHERE id = ?').bind(Number(voucher)).first<{ id: number; type: string; entry_date: string }>();
		if (v) hits.push({ kind: 'voucher', href: `/books/${v.id}`, title: `Voucher #${v.id}`, sub: `${v.type.replace(/_/g, ' ')} · ${v.entry_date}` });
	}
	return json(hits);
};
