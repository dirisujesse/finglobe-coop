/**
 * Shared registration model: option lists, the form shape, and validation rules.
 * Imported by the browser (step-by-step validation) and by the server action
 * (which re-validates everything, since client checks can be bypassed).
 */

export const CATEGORIES = ['Investor', 'Cooperator'] as const;
export const CHANNELS = ['Email', 'WhatsApp', 'Phone', 'SMS'] as const;
export const SOURCES = [
	'Salary / employment',
	'Business income',
	'Personal savings',
	'Professional practice',
	'Investment proceeds',
	'Pension / retirement'
] as const;
export const BANKS = [
	'Access Bank',
	'Citibank',
	'Ecobank',
	'Fidelity Bank',
	'First Bank',
	'FCMB',
	'Globus Bank',
	'GTBank',
	'Keystone Bank',
	'Moniepoint MFB',
	'Opay',
	'Polaris Bank',
	'Providus Bank',
	'Stanbic IBTC',
	'Sterling Bank',
	'Union Bank',
	'UBA',
	'Unity Bank',
	'Wema Bank',
	'Zenith Bank'
] as const;
export const INVESTMENT_TENURES = ['3 months', '6 months', '12 months'] as const;
export const SAVINGS_TENURES = ['12 months', '18 months', '24 months'] as const;
export const LIQUIDATION_OPTIONS = [
	'At maturity',
	'Periodically, by agreement',
	'Roll over principal & interest'
] as const;

export const NOK_RELATIONSHIPS = [
	'Spouse',
	'Parent',
	'Child',
	'Sibling',
	'Other relative',
	'Guardian',
	'Friend',
	'Other'
] as const;

export const DECLARATIONS = [
	'I understand membership is subject to verification and approval by the Society.',
	'I agree to comply with the Society’s registered bye-laws, approved policies and applicable laws.',
	'I acknowledge the financial obligations of my selected membership category.',
	'I confirm that funds I contribute are from legitimate sources.',
	'I understand the investment rate, maturity conditions and early-liquidation penalty.'
] as const;

export const STEPS = [
	{
		label: 'Membership',
		sub: 'Investor or Cooperator',
		title: 'Choose your membership',
		intro: 'Pick the category that fits how you want to grow your money.'
	},
	{
		label: 'Personal details',
		sub: 'Name & contact',
		title: 'Tell us about yourself',
		intro: 'We use these details to verify your application and reach you.'
	},
	{
		label: 'Financial details',
		sub: 'Funds & bank',
		title: 'Source of funds & bank account',
		intro: 'Required for verification. Payouts go only to the account you give here.'
	},
	{
		label: 'Your plan',
		sub: 'Invest, save, hold shares',
		title: 'Set up your plan',
		intro: 'Choose one or more. You can adjust amounts with our team before funding.'
	},
	{
		label: 'Next of kin',
		sub: 'Beneficiary',
		title: 'Next of kin',
		intro: 'The person we contact on your behalf if we can’t reach you.'
	},
	{
		label: 'Declaration',
		sub: 'Review & sign',
		title: 'Review and sign',
		intro: 'Check your details, add a passport photograph and sign.'
	}
] as const;

export const LAST_STEP = STEPS.length - 1;

export const INTEREST_RATE = 0.1;
export const MIN_MONTHLY_SAVINGS = 20_000;
export const MIN_SHAREHOLDING = 3_000_000;
/** Upper bound for any single amount, to reject absurd input (₦100bn). */
export const MAX_AMOUNT = 100_000_000_000;

export type Category = (typeof CATEGORIES)[number];

export interface RegistrationForm {
	cat: Category | '';
	surname: string;
	firstName: string;
	otherNames: string;
	address: string;
	email: string;
	whatsapp: string;
	otherPhone: string;
	channel: (typeof CHANNELS)[number];
	sources: string[];
	otherSource: string;
	bank: string;
	acctNo: string;
	acctName: string;
	inv: boolean;
	/** Naira amounts are kept as digit-only strings while editing. */
	invAmt: string;
	invDate: string;
	invTenure: string;
	invLiq: string;
	sav: boolean;
	savAmt: string;
	savDate: string;
	savTenure: string;
	savLiq: string;
	sh: boolean;
	shAmt: string;
	shDate: string;
	nokName: string;
	nokRel: string;
	/** When true, the next of kin lives at the applicant's residential address. */
	nokSameAddress: boolean;
	nokAddress: string;
	nokPhone: string;
	nokEmail: string;
	signature: string;
	decl: boolean[];
}

export function blankForm(): RegistrationForm {
	return {
		cat: '',
		surname: '',
		firstName: '',
		otherNames: '',
		address: '',
		email: '',
		whatsapp: '',
		otherPhone: '',
		channel: 'WhatsApp',
		sources: [],
		otherSource: '',
		bank: '',
		acctNo: '',
		acctName: '',
		inv: false,
		invAmt: '',
		invDate: '',
		invTenure: '12 months',
		invLiq: 'At maturity',
		sav: false,
		savAmt: '',
		savDate: '',
		savTenure: '12 months',
		savLiq: 'At maturity',
		sh: false,
		shAmt: '',
		shDate: '',
		nokName: '',
		nokRel: '',
		nokSameAddress: false,
		nokAddress: '',
		nokPhone: '',
		nokEmail: '',
		signature: '',
		decl: DECLARATIONS.map(() => false)
	};
}

/** Field name → true (highlight the field) or a message. `plan` and `decl` carry step-level messages. */
export type FieldErrors = Partial<Record<keyof RegistrationForm | 'plan', true | string>>;

const REQUIRED: Partial<Record<number, (keyof RegistrationForm)[]>> = {
	0: ['cat'],
	1: ['surname', 'firstName', 'address', 'email', 'whatsapp'],
	2: ['bank', 'acctNo', 'acctName'],
	4: ['nokName', 'nokAddress', 'nokPhone'],
	5: ['signature']
};

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE = /^\+?[\d\s()-]{7,20}$/;

export function validateStep(step: number, f: RegistrationForm): FieldErrors {
	const e: FieldErrors = {};

	for (const k of REQUIRED[step] ?? []) {
		if (k === 'nokAddress' && f.nokSameAddress) continue;
		if (!String(f[k] ?? '').trim()) e[k] = true;
	}

	if (step === 1) {
		if (f.email && !EMAIL.test(f.email.trim())) e.email = true;
		if (f.whatsapp && !PHONE.test(f.whatsapp.trim())) e.whatsapp = true;
	}

	if (step === 2) {
		if (f.acctNo && !/^\d{10}$/.test(f.acctNo)) e.acctNo = true;
		if (!f.sources.length) e.sources = true;
	}

	if (step === 3) {
		if (!f.inv && !f.sav && !f.sh) e.plan = 'Choose at least one plan.';
		else if (f.cat === 'Investor' && !f.inv)
			e.plan = 'Investors invest — please add an investment. Monthly savings are optional.';
		else if (f.cat === 'Cooperator' && !f.sav)
			e.plan = 'Cooperators save monthly — please add a savings plan.';
		else if (f.cat === 'Cooperator' && !f.sh)
			e.plan = 'Cooperators hold shares — please add a shareholding (min ₦3,000,000).';
		else if (f.inv && !(Number(f.invAmt) > 0)) e.plan = 'Enter your investment amount.';
		else if (f.sav && Number(f.savAmt) < MIN_MONTHLY_SAVINGS)
			e.plan = 'Minimum monthly savings is ₦20,000.';
		else if (f.sh && Number(f.shAmt) < MIN_SHAREHOLDING)
			e.plan = 'Minimum shareholding is ₦3,000,000.';
	}

	if (step === 4) {
		if (f.nokPhone && !PHONE.test(f.nokPhone.trim())) e.nokPhone = true;
		if (f.nokEmail && !EMAIL.test(f.nokEmail.trim())) e.nokEmail = true;
	}

	if (step === 5 && f.decl.some((d) => !d)) e.decl = true;

	return e;
}

/** Validates every step. Returns the first failing step and its errors, or null when the form is complete. */
export function validateAll(f: RegistrationForm): { step: number; errors: FieldErrors } | null {
	for (let step = 0; step <= LAST_STEP; step++) {
		const errors = validateStep(step, f);
		if (Object.keys(errors).length) return { step, errors };
	}
	return null;
}

export function errorMessage(errors: FieldErrors): string {
	if (typeof errors.plan === 'string') return errors.plan;
	if (errors.decl && Object.keys(errors).length === 1)
		return 'Please tick every declaration to continue.';
	return 'Please complete the highlighted fields.';
}

export const formatNaira = (n: number) => '₦' + Math.round(n).toLocaleString('en-NG');

/** Interest on an investment for the given tenure label, e.g. "6 months". */
export const estimatedInterest = (amount: number, tenure: string) =>
	(amount * INTEREST_RATE * parseInt(tenure, 10)) / 12;

export function fullName(f: Pick<RegistrationForm, 'firstName' | 'otherNames' | 'surname'>) {
	return [f.firstName, f.otherNames, f.surname]
		.map((s) => s.trim())
		.filter(Boolean)
		.join(' ');
}

const ONES = [
	'',
	'one',
	'two',
	'three',
	'four',
	'five',
	'six',
	'seven',
	'eight',
	'nine',
	'ten',
	'eleven',
	'twelve',
	'thirteen',
	'fourteen',
	'fifteen',
	'sixteen',
	'seventeen',
	'eighteen',
	'nineteen'
];
const TENS = ['', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety'];

function hundreds(x: number): string {
	let s = '';
	if (x >= 100) {
		s += ONES[Math.floor(x / 100)] + ' hundred';
		x %= 100;
		if (x) s += ' and ';
	}
	if (x >= 20) {
		s += TENS[Math.floor(x / 10)];
		if (x % 10) s += '-' + ONES[x % 10];
	} else s += ONES[x];
	return s;
}

/** 1250000 → "One million, two hundred and fifty thousand naira". */
export function amountInWords(n: number): string {
	if (!n || !Number.isFinite(n) || n < 1) return '';
	n = Math.floor(n);
	const parts: string[] = [];
	for (const [value, label] of [
		[1e9, 'billion'],
		[1e6, 'million'],
		[1e3, 'thousand']
	] as const) {
		if (n >= value) {
			parts.push(hundreds(Math.floor(n / value)) + ' ' + label);
			n %= value;
		}
	}
	if (n) parts.push(hundreds(n));
	const s = parts.join(', ') + ' naira';
	return s.charAt(0).toUpperCase() + s.slice(1);
}
