/** The paper application forms, one per membership category. */
export type FormKind = 'investor' | 'cooperator';

export const FORMS = {
	investor: {
		kind: 'investor',
		category: 'Investor',
		status: 'nominal member',
		title: 'Investor application form',
		path: '/register/form/investor',
		pdf: '/finglobe-investor-form.pdf',
		description: 'Download and print the FinGlobe Cooperative Investor application form: fixed 10% p.a. investments, no registration fee.',
		terms: 'Fixed 10% per annum on investments. No registration fee or shareholding required. Monthly savings are optional.',
		summary: 'Invest for a fixed 10% a year. No fees or shares needed; monthly savings are optional.',
		planNote: 'Choose one (Investment) or both (Investment and Monthly savings).'
	},
	cooperator: {
		kind: 'cooperator',
		category: 'Cooperator',
		status: 'active member',
		title: 'Cooperator membership application form',
		path: '/register/form/cooperator',
		pdf: '/finglobe-cooperator-form.pdf',
		description:
			'Download and print the FinGlobe Cooperative Cooperator membership form: monthly savings, shareholding, voting rights and AGM-approved returns.',
		terms: 'Registration fee ₦10,000. Monthly savings from ₦20,000 and shareholding from ₦3,000,000. Voting rights and AGM-approved returns.',
		summary: 'Save monthly, hold shares, vote, and share in the profits approved at each AGM.',
		planNote: 'Monthly savings and shareholding are required for Cooperators. Investment can be added.'
	}
} as const;
