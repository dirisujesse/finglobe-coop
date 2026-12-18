/** Attachment bytes live in D1 (mail_blobs) in chunks below its 2 MB row limit. */
import type { DB } from '../db/index.ts';

const CHUNK = 900_000;
/** Larger attachments are listed but not kept (Email Routing accepts messages up to 25 MiB). */
export const MAX_STORED = 20 * 1024 * 1024;

export interface AttachmentIn {
	filename: string;
	contentType: string;
	content: Uint8Array;
	contentId?: string;
	inline?: boolean;
}

export interface AttachmentRow {
	id: number;
	message_id: number;
	filename: string;
	content_type: string;
	size: number;
	content_id: string;
	inline: number;
	stored: number;
}

export async function storeAttachments(db: DB, messageId: number, files: AttachmentIn[]) {
	for (const f of files) {
		const size = f.content.byteLength;
		const stored = size <= MAX_STORED ? 1 : 0;
		const res = await db
			.prepare('INSERT INTO mail_attachments (message_id, filename, content_type, size, content_id, inline, stored) VALUES (?, ?, ?, ?, ?, ?, ?)')
			.bind(messageId, f.filename.slice(0, 250), f.contentType.slice(0, 120) || 'application/octet-stream', size, (f.contentId ?? '').slice(0, 250), f.inline ? 1 : 0, stored)
			.run();
		const id = Number(res.meta.last_row_id);
		if (!stored) continue;
		for (let seq = 0, off = 0; off < size || (size === 0 && seq === 0); seq++, off += CHUNK) {
			await db.prepare('INSERT INTO mail_blobs (attachment_id, seq, data) VALUES (?, ?, ?)').bind(id, seq, f.content.slice(off, off + CHUNK).buffer).run();
		}
	}
}

/** The bytes of a stored attachment. */
export async function readAttachment(db: DB, id: number) {
	const { results } = await db.prepare('SELECT data FROM mail_blobs WHERE attachment_id = ? ORDER BY seq').bind(id).all<{ data: unknown }>();
	const parts = results.map(({ data }) =>
		data instanceof ArrayBuffer ? new Uint8Array(data) : ArrayBuffer.isView(data) ? new Uint8Array(data.buffer, data.byteOffset, data.byteLength) : Uint8Array.from(data as number[])
	);
	const out = new Uint8Array(parts.reduce((n, p) => n + p.byteLength, 0));
	let off = 0;
	for (const p of parts) {
		out.set(p, off);
		off += p.byteLength;
	}
	return out;
}

export async function attachmentsFor(db: DB, messageIds: number[]) {
	if (!messageIds.length) return [];
	const { results } = await db
		.prepare(`SELECT * FROM mail_attachments WHERE message_id IN (${messageIds.map(() => '?').join(', ')}) ORDER BY id`)
		.bind(...messageIds)
		.all<AttachmentRow>();
	return results;
}

/** Raster images are safe to show in the page; everything else is downloaded. */
export const SAFE_INLINE = /^image\/(png|jpe?g|gif|webp|avif|bmp)$/i;
