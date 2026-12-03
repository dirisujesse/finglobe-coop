import { error } from '@sveltejs/kit';
import type { D1Database } from '@cloudflare/workers-types/index.ts';
import { bindings } from '@finglobe/shared/server/cf.ts';
import { MIGRATIONS } from './migrations.ts';

export type DB = D1Database;

let ready: Promise<void> | undefined;

async function migrate(db: DB) {
	await db.exec(
		'CREATE TABLE IF NOT EXISTS schema_migrations (version INTEGER PRIMARY KEY, applied_at TEXT NOT NULL)'
	);
	const row = await db.prepare('SELECT MAX(version) AS v FROM schema_migrations').first<{ v: number | null }>();
	const current = row?.v ?? 0;
	for (let i = current; i < MIGRATIONS.length; i++) {
		const version = i + 1;
		// Each migration runs as one atomic batch together with its bookkeeping row.
		const statements = splitSql(MIGRATIONS[i]).map((sql) => db.prepare(sql));
		statements.push(
			db
				.prepare('INSERT INTO schema_migrations (version, applied_at) VALUES (?, ?)')
				.bind(version, new Date().toISOString())
		);
		await db.batch(statements);
		console.info(`[db] applied migration ${version}`);
	}
}

/** Splits a migration into statements (no semicolons inside our string literals). */
function splitSql(sql: string) {
	return sql
		.replace(/--[^\n]*/g, '')
		.split(';')
		.map((s) => s.trim())
		.filter(Boolean);
}

/** The back-office database, migrated to the latest schema. */
export async function getDb(): Promise<DB> {
	const db = bindings().DB;
	if (!db) error(503, 'The back-office database is not configured (wrangler.jsonc → d1_databases).');
	ready ??= migrate(db).catch((err) => {
		ready = undefined; // try again on the next request
		throw err;
	});
	await ready;
	return db;
}

export const nowIso = () => new Date().toISOString();
/** Today's date in Nigeria (WAT, UTC+1) as YYYY-MM-DD. */
export const today = () => new Date(Date.now() + 60 * 60 * 1000).toISOString().slice(0, 10);
export const uid = () => crypto.randomUUID();
