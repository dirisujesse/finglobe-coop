import { error } from '@sveltejs/kit';
import { getDb } from '#lib/server/db/index.ts';
import { requireRole } from '#lib/server/auth/guard.ts';
import { canSee, scopeOf, type Thread } from '#lib/server/mail/common.ts';
import { readAttachment, SAFE_INLINE, type AttachmentRow } from '#lib/server/mail/attachments.ts';
import type { RequestHandler } from './$types';

/** Downloads an attachment. Only plain images are ever shown in the page; everything else is a download. */
export const GET: RequestHandler = async ({ locals, params, url }) => {
	const staff = requireRole(locals, 'viewer');
	const db = await getDb();
	const id = Number(params.id);
	const a = await db
		.prepare(
			`SELECT a.*, t.mailbox_id, t.assigned_to FROM mail_attachments a JOIN mail_messages m ON m.id = a.message_id JOIN mail_threads t ON t.id = m.thread_id WHERE a.id = ?`
		)
		.bind(Number.isInteger(id) ? id : 0)
		.first<AttachmentRow & Pick<Thread, 'mailbox_id' | 'assigned_to'>>();
	if (!a || !a.stored || !canSee(await scopeOf(db, staff), a)) error(404, 'Not found');
	const bytes = await readAttachment(db, a.id);
	const inline = url.searchParams.get('inline') === '1' && SAFE_INLINE.test(a.content_type);
	const ascii = a.filename.replace(/[^\w.\- ()]+/g, '_').slice(0, 150) || 'attachment';
	return new Response(bytes, {
		headers: {
			'content-type': inline ? a.content_type : 'application/octet-stream',
			'content-disposition': `${inline ? 'inline' : 'attachment'}; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(a.filename)}`,
			'content-security-policy': "default-src 'none'; sandbox",
			'x-content-type-options': 'nosniff',
			'cross-origin-resource-policy': 'same-origin',
			'content-length': String(bytes.byteLength)
		}
	});
};
