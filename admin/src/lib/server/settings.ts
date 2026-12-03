import type { DB } from './db/index.ts';

export interface Settings {
	investment_rate_bp: number;
	early_liquidation_charge_bp: number;
	loan_rate_bp: number;
	loan_limit_percent: number;
	registration_fee: number;
	min_monthly_savings: number;
	min_shareholding: number;
	require_2fa: boolean;
	/** Loans are requested, approved by an administrator, then paid out. */
	require_loan_approval: boolean;
	/** First month (YYYY-MM-DD) savings arrears are counted from; empty = from the first recorded transaction. */
	savings_tracking_from: string;
}

export async function getSettings(db: DB): Promise<Settings> {
	const { results } = await db.prepare('SELECT key, value FROM settings').all<{ key: string; value: string }>();
	const m = Object.fromEntries(results.map((r) => [r.key, r.value]));
	const n = (k: string, d: number) => (m[k] !== undefined && Number.isFinite(Number(m[k])) ? Number(m[k]) : d);
	return {
		investment_rate_bp: n('investment_rate_bp', 1000),
		early_liquidation_charge_bp: n('early_liquidation_charge_bp', 1500),
		loan_rate_bp: n('loan_rate_bp', 1000),
		loan_limit_percent: n('loan_limit_percent', 100),
		registration_fee: n('registration_fee', 500000),
		min_monthly_savings: n('min_monthly_savings', 2000000),
		min_shareholding: n('min_shareholding', 300000000),
		require_2fa: m.require_2fa === '1',
		require_loan_approval: m.require_loan_approval !== '0',
		savings_tracking_from: /^\d{4}-\d{2}-\d{2}$/.test(m.savings_tracking_from ?? '') ? m.savings_tracking_from : ''
	};
}

export async function saveSettings(db: DB, values: Partial<Record<keyof Settings | 'settings_reviewed' | 'onboarding_dismissed', string>>) {
	const stmts = Object.entries(values).map(([k, v]) =>
		db.prepare('INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value').bind(k, String(v))
	);
	if (stmts.length) await db.batch(stmts);
}
