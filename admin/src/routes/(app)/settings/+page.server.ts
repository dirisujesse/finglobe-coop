import { getDb } from '#lib/server/db/index.ts';
import { requireRole } from '#lib/server/auth/guard.ts';
import { action } from '#lib/server/backoffice/forms.ts';
import { getSettings, saveSettings } from '#lib/server/settings.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals }) => {
	requireRole(locals, 'admin');
	return { settings: await getSettings(await getDb()) };
};

export const actions: Actions = {
	default: (event) =>
		action(event, 'admin', 'settings.update', async ({ db, form }) => {
			const values = {
				investment_rate_bp: String(form.percentBp('investment_rate', 'Investment rate')),
				early_liquidation_charge_bp: String(form.percentBp('early_charge', 'Early liquidation charge')),
				loan_rate_bp: String(form.percentBp('loan_rate', 'Loan rate')),
				loan_limit_percent: String(Math.round(form.percentBp('loan_limit', 'Loan limit') / 100)),
				registration_fee: String(form.moneyOrZero('registration_fee', 'Registration fee')),
				min_monthly_savings: String(form.moneyOrZero('min_monthly_savings', 'Minimum monthly savings')),
				min_shareholding: String(form.moneyOrZero('min_shareholding', 'Minimum shareholding')),
				require_2fa: form.bool('require_2fa') ? '1' : '0',
				require_loan_approval: form.bool('require_loan_approval') ? '1' : '0',
				savings_tracking_from: form.str('savings_tracking_from', 10) ? form.date('savings_tracking_from', 'Track savings from') : '',
				settings_reviewed: '1'
			};
			await saveSettings(db, values);
			return values;
		})
};
