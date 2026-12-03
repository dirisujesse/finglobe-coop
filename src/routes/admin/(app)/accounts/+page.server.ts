import { getDb, today } from '#lib/server/db/index.ts';
import { accountTotals, normalBalance } from '#lib/server/books/reports.ts';
import { InputError, action } from '#lib/server/backoffice/forms.ts';
import { can } from '#lib/server/auth/guard.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals }) => {
	const db = await getDb();
	const { results: meta } = await db.prepare('SELECT code, system FROM accounts').all<{ code: string; system: number }>();
	const sys = new Set(meta.filter((m) => m.system).map((m) => m.code));
	const accounts = (await accountTotals(db, { to: today() })).map((a) => ({ ...a, balance: normalBalance(a), system: sys.has(a.code) }));
	return { accounts, canEdit: can(locals.staff, 'admin') };
};

const RANGES: Record<string, [string, string]> = { asset: ['1000', '1999'], liability: ['2000', '2999'], equity: ['3000', '3999'], income: ['4000', '4999'], expense: ['5000', '5999'] };

export const actions: Actions = {
	add: (event) =>
		action(event, 'admin', 'accounts.add', async ({ db, form }) => {
			const type = form.str('type');
			if (!RANGES[type]) throw new InputError('Choose an account type.');
			const code = form.required('code', 'Code', 4);
			const [lo, hi] = RANGES[type];
			if (!/^\d{4}$/.test(code) || code < lo || code > hi) throw new InputError(`${type[0].toUpperCase() + type.slice(1)} account codes run from ${lo} to ${hi}.`);
			const isCash = type === 'asset' && form.bool('is_cash');
			try {
				await db.prepare('INSERT INTO accounts (code, name, type, is_cash) VALUES (?, ?, ?, ?)').bind(code, form.required('name', 'Name', 80), type, isCash ? 1 : 0).run();
			} catch {
				throw new InputError(`Account ${code} already exists.`);
			}
			return { code };
		}, (r) => r.code),
	toggle: (event) =>
		action(event, 'admin', 'accounts.toggle', async ({ db, form }) => {
			const code = form.required('code', 'Code', 4);
			const a = await db.prepare('SELECT system, active FROM accounts WHERE code = ?').bind(code).first<{ system: number; active: number }>();
			if (!a) throw new InputError('Account not found.');
			if (a.system) throw new InputError('This account is used by the app’s own postings and can’t be retired.');
			await db.prepare('UPDATE accounts SET active = ? WHERE code = ?').bind(a.active ? 0 : 1, code).run();
			return { code, active: !a.active };
		}, (r) => `${r.code} → ${r.active ? 'active' : 'retired'}`)
};
