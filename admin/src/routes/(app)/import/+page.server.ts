import { fail } from '@sveltejs/kit';
import { getDb, today } from '#lib/server/db/index.ts';
import { requireRole } from '#lib/server/auth/guard.ts';
import { action, InputError } from '#lib/server/backoffice/forms.ts';
import { cashAccounts } from '#lib/server/backoffice/members.ts';
import { commit } from '#lib/server/books/ledger.ts';
import { isDate } from '#lib/server/books/dates.ts';
import { parseNaira } from '@finglobe/shared/money.ts';
import { COLUMNS, MAX_ROWS, openingCashStatements, planImport, type ImportKind } from '#lib/server/backoffice/importer.ts';
import type { Actions, PageServerLoad } from './$types';

const KINDS = Object.keys(COLUMNS) as ImportKind[];
const MAX_BYTES = 1_000_000;

export const load: PageServerLoad = async ({ locals, url }) => {
	requireRole(locals, 'admin');
	const db = await getDb();
	const tab = url.searchParams.get('tab');
	const [cash, history, counts, openingCash] = await Promise.all([
		cashAccounts(db),
		db
			.prepare('SELECT i.kind, i.filename, i.rows, i.as_of, i.created_at, s.email FROM imports i JOIN staff s ON s.id = i.created_by ORDER BY i.id DESC LIMIT 20')
			.all<{ kind: string; filename: string; rows: number; as_of: string; created_at: string; email: string }>(),
		db.prepare('SELECT (SELECT COUNT(*) FROM members) AS members, (SELECT COUNT(*) FROM journal_entries) AS entries').first<{ members: number; entries: number }>(),
		db
			.prepare("SELECT e.id, e.entry_date FROM journal_entries e WHERE e.type = 'opening_balance' AND e.member_id IS NULL AND e.reversed_by IS NULL AND e.reverses IS NULL AND e.memo = 'Opening cash and bank balances' ORDER BY e.id DESC LIMIT 1")
			.first<{ id: number; entry_date: string }>()
	]);
	return {
		tab: tab === 'cash' || KINDS.includes(tab as ImportKind) ? tab! : 'members',
		columns: COLUMNS,
		maxRows: MAX_ROWS,
		cash,
		history: history.results,
		counts: counts ?? { members: 0, entries: 0 },
		openingCash,
		today: today()
	};
};

async function readUpload(fd: FormData) {
	const kind = String(fd.get('kind')) as ImportKind;
	if (!KINDS.includes(kind)) throw new InputError('Choose what you are importing.');
	const asOf = String(fd.get('as_of') ?? '').trim();
	if (!isDate(asOf)) throw new InputError('Enter the date the balances are as of.');
	if (asOf > today()) throw new InputError('The as-of date can’t be in the future.');
	let csv = String(fd.get('csv') ?? '');
	let filename = String(fd.get('filename') ?? '').slice(0, 200);
	const file = fd.get('file');
	if (file instanceof File && file.size) {
		if (file.size > MAX_BYTES) throw new InputError('That file is larger than 1 MB. Split it into smaller files.');
		if (!/\.(csv|txt)$/i.test(file.name)) throw new InputError('Upload a .csv file. In Excel or Google Sheets use File → Save as / Download → CSV.');
		csv = await file.text();
		filename = file.name.slice(0, 200);
	}
	if (!csv.trim()) throw new InputError('Choose a CSV file to upload.');
	if (csv.length > MAX_BYTES) throw new InputError('That file is larger than 1 MB. Split it into smaller files.');
	return { kind, asOf, csv, filename };
}

export const actions: Actions = {
	/** Validate and show what would be imported. Nothing is saved. */
	preview: async ({ locals, request }) => {
		requireRole(locals, 'admin');
		const db = await getDb();
		try {
			const u = await readUpload(await request.formData());
			const plan = await planImport(db, u.kind, u.csv, u.asOf);
			const before = u.filename
				? await db.prepare('SELECT created_at FROM imports WHERE kind = ? AND filename = ? ORDER BY id DESC LIMIT 1').bind(u.kind, u.filename).first<{ created_at: string }>()
				: null;
			return {
				action: 'preview',
				...u,
				error: plan.error,
				rows: plan.rows.map(({ line, values, errors, parsed }) => ({ line, values, errors, parsed: parsed as Record<string, string | number> | null })),
				valid: plan.valid,
				unknownColumns: plan.unknownColumns,
				totals: plan.totals,
				importedBefore: before?.created_at ?? null
			};
		} catch (err) {
			if (err instanceof InputError) return fail(400, { action: 'preview', message: err.message });
			throw err;
		}
	},

	/** Save the previewed file: all rows in one atomic batch, or nothing. */
	commit: (event) =>
		action(
			event,
			'admin',
			'import.commit',
			async ({ db, staff, form }) => {
				const fd = new FormData();
				for (const k of ['kind', 'as_of', 'csv', 'filename']) fd.set(k, form.str(k, MAX_BYTES + 1));
				const u = await readUpload(fd);
				const plan = await planImport(db, u.kind, u.csv, u.asOf);
				if (plan.error) throw new InputError(plan.error);
				const bad = plan.rows.filter((r) => r.errors.length).length;
				if (bad) throw new InputError(`${bad} row${bad > 1 ? 's have' : ' has'} problems. Fix the file and preview it again; nothing was saved.`);
				const statements = plan.statements(db, staff.staffId);
				statements.push(
					db.prepare('INSERT INTO imports (kind, filename, rows, as_of, created_by) VALUES (?, ?, ?, ?, ?)').bind(u.kind, u.filename, plan.valid, u.asOf, staff.staffId)
				);
				await db.batch(statements);
				return { kind: u.kind, imported: plan.valid, filename: u.filename, asOf: u.asOf, totals: plan.totals };
			},
			(r) => `${r.kind}: ${r.imported} rows${r.filename ? ` from ${r.filename}` : ''}`
		),

	/** Opening cash in hand and bank balances, against the Opening balances account. */
	cash: (event) =>
		action(
			event,
			'admin',
			'import.opening_cash',
			async ({ db, staff, form }) => {
				const asOf = form.date('as_of', 'As-of date');
				const accounts = await cashAccounts(db);
				const amounts = accounts.map((a) => {
					const raw = form.str(`amount_${a.code}`, 40);
					const amount = raw ? parseNaira(raw) : 0;
					if (amount === null || amount < 0) throw new InputError(`Enter a valid amount for ${a.name}.`);
					return { account: a.code, amount };
				});
				if (!amounts.some((a) => a.amount > 0)) throw new InputError('Enter at least one balance.');
				const { uid, statements } = openingCashStatements(db, amounts, asOf, staff.staffId);
				const voucher = await commit(db, uid, statements);
				return { voucher, asOf, total: amounts.reduce((s, a) => s + a.amount, 0) };
			},
			(r) => `Voucher ${r.voucher}`
		)
};
