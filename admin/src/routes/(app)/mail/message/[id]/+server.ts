import { error } from '@sveltejs/kit';
import { getDb } from '#lib/server/db/index.ts';
import { requireRole } from '#lib/server/auth/guard.ts';
import { canSee, scopeOf, type Thread } from '#lib/server/mail/common.ts';
import { SAFE_INLINE } from '#lib/server/mail/attachments.ts';
import type { RequestHandler } from './$types';

/**
 * An email's HTML, shown in a sandboxed frame on the conversation page. Scripts, forms and plugins
 * never run (CSP sandbox), and remote images stay blocked unless asked for, so opening an email
 * doesn't tell the sender it was read.
 */
export const GET: RequestHandler = async ({ locals, params, url }) => {
	const staff = requireRole(locals, 'viewer');
	const db = await getDb();
	const id = Number(params.id);
	const m = await db
		.prepare('SELECT m.body_html, t.mailbox_id, t.assigned_to FROM mail_messages m JOIN mail_threads t ON t.id = m.thread_id WHERE m.id = ?')
		.bind(Number.isInteger(id) ? id : 0)
		.first<{ body_html: string } & Pick<Thread, 'mailbox_id' | 'assigned_to'>>();
	if (!m || !canSee(await scopeOf(db, staff), m)) error(404, 'Not found');

	// Pictures embedded in the email (cid:) come from its stored attachments.
	const { results } = await db
		.prepare(`SELECT id, content_id, content_type FROM mail_attachments WHERE message_id = ? AND content_id <> '' AND stored = 1`)
		.bind(id)
		.all<{ id: number; content_id: string; content_type: string }>();
	const cids = new Map(results.filter((a) => SAFE_INLINE.test(a.content_type)).map((a) => [a.content_id.toLowerCase(), a.id]));
	const html = m.body_html
		.replace(/cid:([^"'\s)>]+)/gi, (all, cid: string) => {
			let key = cid;
			try {
				key = decodeURIComponent(cid);
			} catch {
				// not encoded
			}
			const att = cids.get(key.toLowerCase());
			return att ? `/mail/attachment/${att}?inline=1` : all;
		})
		// Links open in a new tab that can't reach back into this page (the first rel attribute wins).
		.replace(/<(a|area)(\s)/gi, '<$1 rel="noopener noreferrer"$2');

	const remote = url.searchParams.get('images') === '1';
	const csp = [
		"default-src 'none'",
		`img-src 'self' data:${remote ? ' https: http:' : ''}`,
		`style-src 'unsafe-inline'${remote ? ' https:' : ''}`,
		`font-src data:${remote ? ' https:' : ''}`,
		"base-uri 'none'",
		"form-action 'none'",
		"frame-ancestors 'self'",
		'sandbox allow-same-origin allow-popups allow-popups-to-escape-sandbox'
	].join('; ');
	const head = `<!doctype html><meta charset="utf-8"><meta name="referrer" content="no-referrer"><base target="_blank"><style>html,body{margin:0;padding:0;background:#fff}body{font:14.5px/1.55 Arial,Helvetica,sans-serif;color:#0E1B3D;overflow-wrap:anywhere}img{max-width:100%;height:auto}table{max-width:100%}</style>`;
	return new Response(head + html, {
		headers: {
			'content-type': 'text/html; charset=utf-8',
			'content-security-policy': csp,
			'x-frame-options': 'SAMEORIGIN',
			'x-content-type-options': 'nosniff'
		}
	});
};
