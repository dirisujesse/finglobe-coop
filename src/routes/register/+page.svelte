<script lang="ts">
	import { onMount, tick } from 'svelte';
	import { deserialize } from '$app/forms';
	import { page } from '$app/state';
	import Logo from '@finglobe/shared/components/Logo.svelte';
	import Seo from '#lib/components/Seo.svelte';
	import { track } from '#lib/analytics.ts';
	import {
		BANKS,
		CATEGORIES,
		CHANNELS,
		DECLARATIONS,
		INVESTMENT_TENURES,
		LAST_STEP,
		LIQUIDATION_OPTIONS,
		NOK_RELATIONSHIPS,
		SAVINGS_TENURES,
		SOURCES,
		STEPS,
		amountInWords,
		blankForm,
		errorMessage,
		estimatedInterest,
		formatNaira,
		fullName,
		validateStep,
		type Category,
		type FieldErrors,
		type RegistrationForm
	} from '@finglobe/shared/registration.ts';
	import { SITE } from '@finglobe/shared/site.ts';

	import type { Draft } from '#lib/drafts.ts';

	const MAX_PHOTO_BYTES = 5 * 1024 * 1024;

	interface Receipt {
		ref: string;
		firstName: string;
		channel: string;
	}

	/** `loading` until drafts are read; `resume` lists unfinished drafts; `form`; `done` after submitting. */
	type View = 'loading' | 'resume' | 'form' | 'done';

	let view = $state<View>('loading');
	let step = $state(0);
	let f = $state<RegistrationForm>(blankForm());
	let errors = $state<FieldErrors>({});
	let message = $state('');
	let receipt = $state<Receipt | null>(null);
	let photo = $state<File | null>(null);
	let photoUrl = $state('');
	let photoError = $state('');
	let submitting = $state(false);
	let honeypot = $state('');
	let card: HTMLElement | undefined = $state();

	const done = $derived(view === 'done');
	const coop = $derived(f.cat === 'Cooperator');
	const showError = $derived(Boolean(message) || Object.keys(errors).length > 0);
	const progress = $derived(done ? 100 : view === 'form' ? (step / STEPS.length) * 100 + 4 : 0);

	// ---------------------------------------------------------------------------
	// Drafts: unfinished applications are autosaved to IndexedDB on this device (see #lib/drafts.ts).
	// A draft is only created once the person changes something, and it is deleted on submit.

	let store: typeof import('#lib/drafts.ts') | undefined;
	let drafts = $state<Draft[]>([]);
	let draftId: number | null = null;
	/** Snapshot of the form when it was opened; autosave starts once the form differs from it. */
	let baseline = '';
	let baselinePhoto: File | null = null;
	let saveTimer: ReturnType<typeof setTimeout> | undefined;
	let saving: Promise<unknown> = Promise.resolve();

	const snapshot = () => JSON.stringify({ step, f });

	onMount(() => {
		(async () => {
			try {
				store = await import('#lib/drafts.ts');
				drafts = await store.listDrafts();
			} catch {
				// IndexedDB unavailable (e.g. some private modes): the form still works without drafts.
			}
			if (drafts.length) view = 'resume';
			else startNew();
		})();
		return () => {
			clearTimeout(saveTimer);
			if (photoUrl) URL.revokeObjectURL(photoUrl);
		};
	});

	$effect(() => {
		const current = snapshot();
		const currentPhoto = photo;
		if (view !== 'form' || !store) return;
		if (current === baseline && currentPhoto === baselinePhoto) return;
		clearTimeout(saveTimer);
		saveTimer = setTimeout(persist, 400);
	});

	function persist() {
		if (!store || view !== 'form') return;
		const s = store;
		const data = { step, form: f, photo };
		// Chain saves so the first one's new id is known before the next runs.
		saving = saving
			.then(async () => {
				const isNew = draftId === null;
				draftId = await s.saveDraft(draftId, data);
				if (isNew) track('registration_start', { membership: data.form.cat || undefined });
			})
			.catch(() => {});
	}

	function open(state: { step: number; form: RegistrationForm; photo: File | null; id: number | null }) {
		clearTimeout(saveTimer);
		resetForm();
		draftId = state.id;
		f = state.form;
		step = state.step;
		photo = state.photo;
		photoUrl = state.photo ? URL.createObjectURL(state.photo) : '';
		baseline = snapshot();
		baselinePhoto = photo;
		receipt = null;
		view = 'form';
	}

	function startNew() {
		const form = blankForm();
		const cat = page.url.searchParams.get('cat');
		if (CATEGORIES.includes(cat as Category)) form.cat = cat as Category;
		open({ step: 0, form, photo: null, id: null });
	}

	function resume(d: Draft) {
		track('registration_resume', { step: d.step + 1 });
		const p = d.photo ? new File([d.photo], 'passport.jpg', { type: d.photo.type || 'image/jpeg' }) : null;
		open({ step: d.step, form: d.form, photo: p, id: d.id });
	}

	async function discard(d: Draft) {
		if (!confirm(`Delete the unfinished application for ${draftName(d)}? This can't be undone.`)) return;
		await store?.deleteDraft(d.id);
		drafts = drafts.filter((x) => x.id !== d.id);
		if (!drafts.length) startNew();
	}

	/** Deletes the current draft (if any) and returns to a blank step 1. */
	async function startOver() {
		if (!confirm('Clear everything you have entered and start again?')) return;
		track('registration_start_over', { step: step + 1 });
		clearTimeout(saveTimer);
		await saving;
		if (draftId !== null) await store?.deleteDraft(draftId);
		drafts = drafts.filter((x) => x.id !== draftId);
		startNew();
		window.scrollTo({ top: 0 });
	}

	const draftName = (d: Draft) => fullName(d.form) || 'Unnamed applicant';

	function lastEdited(ts: number) {
		const mins = Math.round((Date.now() - ts) / 60000);
		if (mins < 1) return 'just now';
		if (mins < 60) return `${mins} min ago`;
		const hours = Math.round(mins / 60);
		if (hours < 24) return `${hours} hour${hours > 1 ? 's' : ''} ago`;
		return new Date(ts).toLocaleDateString('en-NG', { day: 'numeric', month: 'short' });
	}

	// ---------------------------------------------------------------------------
	// Helpers

	function clearError(key: keyof FieldErrors) {
		if (errors[key]) {
			const { [key]: _, ...rest } = errors;
			errors = rest;
		}
		message = '';
	}

	const digitsOnly = (v: string, max = 12) => v.replace(/\D/g, '').slice(0, max);
	const grouped = (v: string) => (v ? Number(v).toLocaleString('en-NG') : '');

	async function goTo(target: number) {
		step = target;
		await tick();
		if (card && card.getBoundingClientRect().top < 0) {
			card.scrollIntoView({ behavior: 'smooth', block: 'start' });
		}
	}

	function pickCategory(cat: Category) {
		f.cat = cat;
		if (cat !== 'Cooperator') f.sh = false;
		errors = {};
		message = '';
	}

	function toggleSource(source: string) {
		f.sources = f.sources.includes(source)
			? f.sources.filter((s) => s !== source)
			: [...f.sources, source];
		clearError('sources');
	}

	function togglePlan(key: 'inv' | 'sav' | 'sh') {
		f[key] = !f[key];
		errors = {};
		message = '';
	}

	function toggleDeclaration(i: number) {
		f.decl[i] = !f.decl[i];
		clearError('decl');
	}

	/** Shrinks phone photos to a sensible passport size before upload. Falls back to the original file. */
	async function preparePhoto(file: File): Promise<File> {
		try {
			const bitmap = await createImageBitmap(file);
			const scale = Math.min(1, 1000 / Math.max(bitmap.width, bitmap.height));
			const canvas = document.createElement('canvas');
			canvas.width = Math.round(bitmap.width * scale);
			canvas.height = Math.round(bitmap.height * scale);
			canvas.getContext('2d')?.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
			bitmap.close();
			const blob = await new Promise<Blob | null>((resolve) =>
				canvas.toBlob(resolve, 'image/jpeg', 0.85)
			);
			if (!blob) return file;
			return new File([blob], 'passport.jpg', { type: 'image/jpeg' });
		} catch {
			return file;
		}
	}

	async function onPhoto(e: Event & { currentTarget: HTMLInputElement }) {
		const file = e.currentTarget.files?.[0];
		if (!file) return;
		photoError = '';
		const prepared = await preparePhoto(file);
		if (!['image/jpeg', 'image/png', 'image/webp'].includes(prepared.type)) {
			photoError = 'Please choose a JPEG, PNG or WebP image.';
			return;
		}
		if (prepared.size > MAX_PHOTO_BYTES) {
			photoError = 'That image is larger than 5 MB. Please choose a smaller one.';
			return;
		}
		if (photoUrl) URL.revokeObjectURL(photoUrl);
		photo = prepared;
		photoUrl = URL.createObjectURL(prepared);
	}

	// ---------------------------------------------------------------------------
	// Navigation & submission

	async function next(e?: SubmitEvent) {
		e?.preventDefault();
		if (submitting) return;
		const found = validateStep(step, f);
		if (Object.keys(found).length) {
			errors = found;
			message = '';
			track('registration_error', { step: step + 1, kind: 'validation' });
			return;
		}
		errors = {};
		message = '';
		if (step < LAST_STEP) {
			// Funnel: which steps people complete, and where they drop off.
			track('registration_step', { step: step + 1, step_name: STEPS[step].label, membership: f.cat || undefined });
			return goTo(step + 1);
		}
		await submit();
	}

	function back() {
		if (step > 0) {
			errors = {};
			message = '';
			goTo(step - 1);
		}
	}

	async function submit() {
		submitting = true;
		const body = new FormData();
		body.set('payload', JSON.stringify(f));
		body.set('website', honeypot);
		if (photo) body.set('photo', photo, photo.name);

		try {
			const res = await fetch('?/submit', {
				method: 'POST',
				body,
				headers: { 'x-sveltekit-action': 'true' }
			});
			const result = deserialize(await res.text());

			if (result.type === 'success' && typeof result.data?.ref === 'string') {
				receipt = { ref: result.data.ref, firstName: f.firstName.trim(), channel: f.channel };
				view = 'done';
				// GA4's recommended event for completed sign-ups; mark it as a key event in Firebase.
				track('sign_up', {
					method: 'membership_form',
					membership: f.cat || undefined,
					with_photo: Boolean(photo)
				});
				// The application is on the server now; drop the local copy and its bank details.
				clearTimeout(saveTimer);
				await saving;
				if (draftId !== null) {
					await store?.deleteDraft(draftId).catch(() => {});
					drafts = drafts.filter((x) => x.id !== draftId);
				}
				draftId = null;
				resetForm();
				window.scrollTo({ top: 0 });
			} else if (result.type === 'failure') {
				const data = result.data ?? {};
				track('registration_error', { step: step + 1, kind: res.status >= 500 ? 'server' : 'rejected' });
				message = typeof data.message === 'string' ? data.message : 'Please check your details.';
				if (typeof data.step === 'number' && data.step !== step) await goTo(data.step);
				errors = (data.errors as FieldErrors | undefined) ?? {};
			} else {
				track('registration_error', { step: step + 1, kind: 'server' });
				message = 'Something went wrong while sending your application. Please try again.';
			}
		} catch {
			track('registration_error', { step: step + 1, kind: 'network' });
			message = 'We could not reach the server. Check your connection and try again.';
		} finally {
			submitting = false;
		}
	}

	function resetForm() {
		f = blankForm();
		step = 0;
		errors = {};
		message = '';
		if (photoUrl) URL.revokeObjectURL(photoUrl);
		photo = null;
		photoUrl = '';
		photoError = '';
	}

	/** After submitting: offer the other unfinished drafts, or a fresh form. */
	function another() {
		if (drafts.length) {
			resetForm();
			receipt = null;
			view = 'resume';
		} else startNew();
		window.scrollTo({ top: 0 });
	}

	// ---------------------------------------------------------------------------
	// Derived view data

	const categories = [
		{
			name: 'Investor' as const,
			tag: 'NOMINAL MEMBER',
			points: [
				'Fixed 10% returns per annum',
				'No registration or brokerage fees',
				'Savings optional, no shareholding',
				'No dividend or voting rights'
			]
		},
		{
			name: 'Cooperator' as const,
			tag: 'ACTIVE MEMBER',
			points: [
				`${formatNaira(SITE.registrationFee)} one-time registration`,
				'Monthly savings from ₦20,000 (required)',
				'Shareholding from ₦3,000,000 (required)',
				'Dividends and voting rights after AGM'
			]
		}
	];

	type AmountKey = 'invAmt' | 'savAmt' | 'shAmt';
	type DateKey = 'invDate' | 'savDate' | 'shDate';
	interface PlanView {
		key: 'inv' | 'sav' | 'sh';
		title: string;
		sub: string;
		req: string;
		amountKey: AmountKey;
		amountLabel: string;
		placeholder: string;
		dateKey: DateKey;
		tenures?: readonly string[];
		tenureKey?: 'invTenure' | 'savTenure';
		liqKey?: 'invLiq' | 'savLiq';
		note: string;
		estimate?: number;
	}

	const plans = $derived.by<PlanView[]>(() => {
		const list: PlanView[] = [
			{
				key: 'inv',
				title: 'Investment',
				sub: 'Lump sum at a fixed 10% per annum',
				req: coop ? 'OPTIONAL' : 'REQUIRED',
				amountKey: 'invAmt',
				amountLabel: 'Investment amount',
				placeholder: '1,000,000',
				dateKey: 'invDate',
				tenures: INVESTMENT_TENURES,
				tenureKey: 'invTenure',
				liqKey: 'invLiq',
				note: 'Liquidation within 24 working hours on written request to info@finglobecoop.com. Liquidating before maturity attracts a 15% charge on accrued interest only.',
				estimate: Number(f.invAmt) > 0 ? estimatedInterest(Number(f.invAmt), f.invTenure) : undefined
			},
			{
				key: 'sav',
				title: 'Monthly savings',
				sub: 'Build a habit, from ₦20,000 a month',
				req: coop ? 'REQUIRED' : 'OPTIONAL',
				amountKey: 'savAmt',
				amountLabel: 'Monthly amount (min ₦20,000)',
				placeholder: '20,000',
				dateKey: 'savDate',
				tenures: SAVINGS_TENURES,
				tenureKey: 'savTenure',
				liqKey: 'savLiq',
				note: 'Savings liquidated before maturity attract a 15% charge on accrued interest only, per FinGlobe bye-laws.'
			}
		];
		if (coop) {
			list.push({
				key: 'sh',
				title: 'Shareholding',
				sub: 'Own a stake, vote and share in profits',
				req: 'REQUIRED',
				amountKey: 'shAmt',
				amountLabel: 'Shareholding amount (min ₦3,000,000)',
				placeholder: '3,000,000',
				dateKey: 'shDate',
				note: 'Dividends are variable, based on annual performance and approved at the AGM. Share sales are processed within three months.'
			});
		}
		return list;
	});

	const applicantName = $derived(fullName(f) || '—');

	const summary = $derived.by(() => {
		const rows: [string, string][] = [
			['Membership', f.cat || '—'],
			['Name', applicantName],
			['Email', f.email || '—'],
			['WhatsApp', f.whatsapp || '—'],
			['Bank', f.bank ? `${f.bank} · ${f.acctNo}` : '—'],
			['Next of kin', f.nokName || '—']
		];
		if (f.inv && f.invAmt) rows.push(['Investment', `${formatNaira(+f.invAmt)} · ${f.invTenure}`]);
		if (f.sav && f.savAmt)
			rows.push(['Monthly savings', `${formatNaira(+f.savAmt)} · ${f.savTenure}`]);
		if (f.sh && f.shAmt) rows.push(['Shareholding', formatNaira(+f.shAmt)]);
		return rows;
	});
</script>

<Seo
	title="Become a Member | FinGlobe Cooperative Application"
	description="Apply online to join FinGlobe Cooperative in Benin City as an Investor (fixed 10% p.a.) or a Cooperator (savings, shares and profit share). Takes about 8 minutes."
	path="/register"
/>

{#snippet text(
	key: 'surname' | 'firstName' | 'otherNames' | 'address' | 'email' | 'whatsapp' | 'otherPhone' | 'otherSource' | 'acctName' | 'nokName' | 'nokRel' | 'nokAddress' | 'nokPhone' | 'nokEmail',
	label: string,
	opts: { required?: boolean; type?: string; placeholder?: string; autocomplete?: HTMLInputElement['autocomplete']; white?: boolean } = {}
)}
	<label class="field">
		<span class="label">{label}{#if opts.required}&nbsp;<span class="req">*</span>{/if}</span>
		<input
			type={opts.type ?? 'text'}
			bind:value={f[key]}
			oninput={() => clearError(key)}
			placeholder={opts.placeholder}
			autocomplete={opts.autocomplete}
			required={opts.required}
			aria-invalid={errors[key] ? 'true' : undefined}
			class:invalid={errors[key]}
			class:white={opts.white}
		/>
	</label>
{/snippet}

{#snippet chips(options: readonly string[], isOn: (o: string) => boolean, pick: (o: string) => void, label: string, multi = false)}
	<div class="chips" role={multi ? 'group' : 'radiogroup'} aria-label={label}>
		{#each options as option (option)}
			<button
				type="button"
				class="chip"
				class:on={isOn(option)}
				role={multi ? 'checkbox' : 'radio'}
				aria-checked={isOn(option)}
				onclick={() => pick(option)}>{option}</button
			>
		{/each}
	</div>
{/snippet}

<div class="page">
	<header>
		<div class="header-inner">
			<a href="/" aria-label="FinGlobe Cooperative — home"><Logo size={32} /></a>
			<span class="help"
				>Need help? <a href="https://wa.me/2348149831092">WhatsApp 0814 983 1092</a></span
			>
		</div>
	</header>

	<main>
		<aside>
			<div class="intro">
				<span class="eyebrow">MEMBERSHIP APPLICATION</span>
				<h1>Join FinGlobe</h1>
				<p>About 8 minutes. Your progress is saved on this device as you go, so you can finish later.</p>
				<p class="paper">Prefer paper? <a href="/register/form">Download a paper form</a></p>
			</div>
			<ol class="step-list">
				{#each STEPS as s, i (s.label)}
					{@const current = i === step && view === 'form'}
					{@const past = i < step || done}
					<li>
						<button
							type="button"
							class="step-row"
							class:current
							class:past
							disabled={!(i < step && !done)}
							aria-current={current ? 'step' : undefined}
							onclick={() => {
								errors = {};
								message = '';
								goTo(i);
							}}
						>
							<span class="mark">{past ? '✓' : i + 1}</span>
							<span class="step-text"
								><span class="step-label">{s.label}</span><span class="step-sub">{s.sub}</span></span
							>
						</button>
					</li>
				{/each}
			</ol>
			<div class="notice">
				Applications are subject to verification and approval under the Society’s registered
				bye-laws. Reg. No. 0094036.
			</div>
		</aside>

		<section class="card" bind:this={card} aria-live="polite">
			<div class="progress" aria-hidden="true"><div style:width="{progress}%"></div></div>
			<div class="card-body">
				{#if view === 'loading'}
					<p class="loading">Loading…</p>
				{:else if view === 'resume'}
					<div class="resume">
						<div class="step-head">
							<span class="step-count">UNFINISHED APPLICATIONS</span>
							<h2>Pick up where you left off</h2>
							<p>
								{drafts.length === 1
									? 'You started an application on this device.'
									: `You have ${drafts.length} unfinished applications on this device.`}
								Continue it, or start a new one. Drafts are kept only on this device and are deleted after
								30 days.
							</p>
						</div>
						<ul class="drafts">
							{#each drafts as d (d.id)}
								<li class="draft">
									<div class="draft-info">
										<span class="draft-name">{draftName(d)}</span>
										<span class="draft-meta"
											>{d.form.cat || 'Membership not chosen'} · Step {d.step + 1} of {STEPS.length}: {STEPS[d.step]
												.label} · edited {lastEdited(d.updatedAt)}</span
										>
									</div>
									<div class="draft-actions">
										<button type="button" class="link-btn danger" onclick={() => discard(d)}>Delete</button>
										<button type="button" class="btn btn-blue" onclick={() => resume(d)}>Continue</button>
									</div>
								</li>
							{/each}
						</ul>
						<button type="button" class="btn btn-ghost" onclick={startNew}>Start a new application</button>
					</div>
				{:else if view === 'done' && receipt}
					<div class="done">
						<span class="tick" aria-hidden="true">✓</span>
						<h2>Application received{receipt.firstName ? `, ${receipt.firstName}` : ''}.</h2>
						<p>
							Your reference is <b class="ref">{receipt.ref}</b>. Our Administrative Secretary will
							verify your details and reach you by {receipt.channel} within 24 working hours with next
							steps and payment instructions.
						</p>
						<div class="done-actions">
							<a href="/" class="btn btn-blue">Back to home</a>
							<button type="button" class="btn btn-ghost" onclick={another}
								>Start another application</button
							>
						</div>
					</div>
				{:else}
					<form class="steps-form" novalidate onsubmit={next}>
						<div class="step-head">
							<div class="step-top">
								<span class="step-count">STEP {step + 1} OF {STEPS.length}</span>
								<button type="button" class="link-btn" onclick={startOver}>Start over</button>
							</div>
							<h2>{STEPS[step].title}</h2>
							<p>{STEPS[step].intro}</p>
						</div>

						<!-- Honeypot for bots; hidden from people and assistive tech. -->
						<div class="sr-only" aria-hidden="true">
							<label>Website <input tabindex="-1" autocomplete="off" bind:value={honeypot} /></label>
						</div>

						{#if step === 0}
							<div class="cats" role="radiogroup" aria-label="Membership category">
								{#each categories as c (c.name)}
									<button
										type="button"
										class="cat"
										class:on={f.cat === c.name}
										class:invalid={errors.cat}
										role="radio"
										aria-checked={f.cat === c.name}
										onclick={() => pickCategory(c.name)}
									>
										<span class="cat-top">
											<span class="cat-tag">{c.tag}</span>
											<span class="radio"><span></span></span>
										</span>
										<span class="cat-name">{c.name}</span>
										<span class="cat-points">
											{#each c.points as p (p)}
												<span><span class="dash">—</span>{p}</span>
											{/each}
										</span>
									</button>
								{/each}
							</div>
							<p class="hint">
								Investors may apply to upgrade to Cooperator status once they meet the requirements and
								obtain approval.
							</p>
						{:else if step === 1}
							<div class="grid g200">
								{@render text('surname', 'Surname', { required: true, autocomplete: 'family-name' })}
								{@render text('firstName', 'First name', { required: true, autocomplete: 'given-name' })}
								{@render text('otherNames', 'Other names', { autocomplete: 'additional-name' })}
							</div>
							{@render text('address', 'Residential address', {
								required: true,
								placeholder: 'House number, street, city, state',
								autocomplete: 'street-address'
							})}
							<div class="grid g240">
								{@render text('email', 'Email address', {
									required: true,
									type: 'email',
									placeholder: 'you@example.com',
									autocomplete: 'email'
								})}
								{@render text('whatsapp', 'WhatsApp number', {
									required: true,
									type: 'tel',
									placeholder: '0803 000 0000',
									autocomplete: 'tel'
								})}
								{@render text('otherPhone', 'Other phone number(s)', { type: 'tel' })}
							</div>
							<div class="group">
								<span class="label" id="channel-label">Preferred communication channel</span>
								{@render chips(
									CHANNELS,
									(o) => f.channel === o,
									(o) => (f.channel = o as RegistrationForm['channel']),
									'Preferred communication channel'
								)}
							</div>
						{:else if step === 2}
							<div class="group">
								<span class="label"
									>Source of funds&nbsp;<span class="req">*</span>
									<span class="label-note">— select all that apply</span></span
								>
								{@render chips(SOURCES, (o) => f.sources.includes(o), toggleSource, 'Source of funds', true)}
								{#if errors.sources}<span class="field-error">Select at least one source.</span>{/if}
							</div>
							{@render text('otherSource', 'Other legitimate sources')}
							<div class="bank-box">
								<div class="bank-head">
									<span class="bank-title">Bank account for payments &amp; liquidations</span>
									<span class="bank-sub">All liquidations and payments are made only to this account.</span>
								</div>
								<div class="grid g200">
									<label class="field">
										<span class="label">Bank&nbsp;<span class="req">*</span></span>
										<select
											bind:value={f.bank}
											onchange={() => clearError('bank')}
											class:invalid={errors.bank}
											aria-invalid={errors.bank ? 'true' : undefined}
										>
											<option value="">Select bank</option>
											{#each BANKS as b (b)}<option value={b}>{b}</option>{/each}
										</select>
									</label>
									<label class="field">
										<span class="label">Account number&nbsp;<span class="req">*</span></span>
										<input
											class="white mono-input"
											inputmode="numeric"
											maxlength="10"
											placeholder="10 digits"
											value={f.acctNo}
											oninput={(e) => {
												f.acctNo = digitsOnly(e.currentTarget.value, 10);
												e.currentTarget.value = f.acctNo;
												clearError('acctNo');
											}}
											class:invalid={errors.acctNo}
											aria-invalid={errors.acctNo ? 'true' : undefined}
										/>
									</label>
									{@render text('acctName', 'Account name', { required: true, white: true })}
								</div>
							</div>
						{:else if step === 3}
							<div class="plans">
								{#each plans as p (p.key)}
									{@const on = f[p.key]}
									<div class="plan" class:on>
										<button
											type="button"
											class="plan-toggle"
											aria-expanded={on}
											onclick={() => togglePlan(p.key)}
										>
											<span class="box" aria-hidden="true">{on ? '✓' : ''}</span>
											<span class="plan-text"
												><span class="plan-title">{p.title}</span><span class="plan-sub">{p.sub}</span></span
											>
											<span class="plan-req">{p.req}</span>
										</button>
										{#if on}
											<div class="plan-body">
												<div class="grid g220">
													<label class="field">
														<span class="label">{p.amountLabel}</span>
														<span class="money">
															<span aria-hidden="true">₦</span>
															<input
																inputmode="numeric"
																placeholder={p.placeholder}
																value={grouped(f[p.amountKey])}
																oninput={(e) => {
																	f[p.amountKey] = digitsOnly(e.currentTarget.value);
																	e.currentTarget.value = grouped(f[p.amountKey]);
																	message = '';
																	errors = {};
																}}
															/>
														</span>
														<span class="words">{amountInWords(Number(f[p.amountKey]))}</span>
													</label>
													<label class="field">
														<span class="label">Commencement date</span>
														<input type="date" bind:value={f[p.dateKey]} />
													</label>
												</div>
												{#if p.tenures && p.tenureKey && p.liqKey}
													{@const tenureKey = p.tenureKey}
													{@const liqKey = p.liqKey}
													<div class="group">
														<span class="label">Tenure</span>
														{@render chips(
															p.tenures,
															(o) => f[tenureKey] === o,
															(o) => (f[tenureKey] = o),
															`${p.title} tenure`
														)}
													</div>
													<div class="group">
														<span class="label">Liquidation preference</span>
														{@render chips(
															LIQUIDATION_OPTIONS,
															(o) => f[liqKey] === o,
															(o) => (f[liqKey] = o),
															`${p.title} liquidation preference`
														)}
													</div>
												{/if}
												{#if p.estimate !== undefined}
													<div class="estimate">
														<span>Estimated interest at 10% p.a.</span>
														<span class="estimate-value">+{formatNaira(p.estimate)}</span>
													</div>
												{/if}
												<p class="plan-note">{p.note}</p>
											</div>
										{/if}
									</div>
								{/each}
							</div>
						{:else if step === 4}
							<div class="grid g240">
								{@render text('nokName', 'Full name', { required: true })}
								<label class="field">
									<span class="label">Relationship</span>
									<select bind:value={f.nokRel} onchange={() => clearError('nokRel')}>
										<option value="">Select relationship</option>
										{#each NOK_RELATIONSHIPS as r (r)}<option value={r}>{r}</option>{/each}
									</select>
								</label>
							</div>
							<div class="group">
								{#if f.nokSameAddress}
									<label class="field">
										<span class="label">Address&nbsp;<span class="req">*</span></span>
										<input value={f.address} disabled />
									</label>
								{:else}
									{@render text('nokAddress', 'Address', { required: true })}
								{/if}
								<label class="same-address">
									<input
										type="checkbox"
										bind:checked={f.nokSameAddress}
										onchange={() => clearError('nokAddress')}
									/>
									Same as my residential address
								</label>
							</div>
							<div class="grid g240">
								{@render text('nokPhone', 'Phone number(s)', { required: true, type: 'tel' })}
								{@render text('nokEmail', 'Email address', { type: 'email' })}
							</div>
						{:else if step === 5}
							<dl class="summary">
								{#each summary as [k, v] (k)}
									<div><dt>{k}</dt><dd>{v}</dd></div>
								{/each}
							</dl>
							<div class="declare">
								<div class="photo-col">
									<label class="photo" style:background-image={photoUrl ? `url(${photoUrl})` : undefined}>
										<input type="file" accept="image/jpeg,image/png,image/webp" onchange={onPhoto} />
										{#if !photoUrl}<span>Upload recent passport photograph</span>{:else}<span class="sr-only"
												>Change passport photograph</span
											>{/if}
									</label>
									{#if photoError}<span class="field-error">{photoError}</span>{/if}
								</div>
								<div class="statements">
									<p>
										I, <b>{applicantName}</b>, of <b>{f.address || '—'}</b>, declare that the information
										supplied in this application is true, accurate and complete.
									</p>
									{#each DECLARATIONS as statement, i (statement)}
										<button
											type="button"
											class="check"
											class:invalid={errors.decl && !f.decl[i]}
											role="checkbox"
											aria-checked={f.decl[i]}
											onclick={() => toggleDeclaration(i)}
										>
											<span class="box" class:on={f.decl[i]} aria-hidden="true">{f.decl[i] ? '✓' : ''}</span>{statement}
										</button>
									{/each}
								</div>
							</div>
							<label class="field signature">
								<span class="label">Type your full name as signature&nbsp;<span class="req">*</span></span>
								<input
									bind:value={f.signature}
									oninput={() => clearError('signature')}
									autocomplete="name"
									class:invalid={errors.signature}
									aria-invalid={errors.signature ? 'true' : undefined}
								/>
							</label>
						{/if}

						{#if showError}
							<div class="alert" role="alert">{message || errorMessage(errors)}</div>
						{/if}

						<div class="actions">
							<button type="button" class="back" class:hidden={step === 0} onclick={back}>← Back</button>
							<button type="submit" class="btn btn-red" disabled={submitting}>
								{#if submitting}Sending…{:else if step === LAST_STEP}Submit application{:else}Continue →{/if}
							</button>
						</div>
					</form>
				{/if}
			</div>
		</section>
	</main>
</div>

<style>
	.page {
		min-height: 100vh;
		display: flex;
		flex-direction: column;
	}
	h1,
	h2,
	p {
		margin: 0;
	}

	header {
		background: #fff;
		border-bottom: 1px solid var(--line);
	}
	.header-inner {
		max-width: 1200px;
		margin: 0 auto;
		padding: 14px 24px;
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 16px;
		flex-wrap: wrap;
	}
	.help {
		font-size: 14px;
		color: var(--muted);
	}
	.help a {
		font-weight: 600;
	}
	.intro .paper {
		font-size: 14px;
	}
	.intro .paper a {
		font-weight: 600;
	}

	main {
		max-width: 1200px;
		width: 100%;
		margin: 0 auto;
		padding: clamp(28px, 4vw, 56px) 24px 80px;
		display: flex;
		flex-wrap: wrap;
		gap: 40px;
		align-items: flex-start;
	}

	/* Sidebar */
	aside {
		flex: 1 1 260px;
		display: flex;
		flex-direction: column;
		gap: 24px;
		position: sticky;
		top: 24px;
		max-width: 340px;
	}
	.intro {
		display: flex;
		flex-direction: column;
		gap: 10px;
	}
	.intro .eyebrow {
		font-size: 12px;
	}
	h1 {
		font-size: 32px;
		line-height: 1.08;
		letter-spacing: -0.03em;
		font-weight: 700;
	}
	.intro p {
		font-size: 15px;
		line-height: 1.55;
		color: var(--muted);
	}
	.step-list {
		list-style: none;
		margin: 0;
		padding: 0;
		display: flex;
		flex-direction: column;
		gap: 2px;
	}
	.step-row {
		width: 100%;
		display: flex;
		align-items: center;
		gap: 14px;
		padding: 11px 12px;
		border: 0;
		border-radius: var(--radius-sm);
		background: transparent;
		text-align: left;
		color: inherit;
		cursor: default;
	}
	.step-row:not(:disabled) {
		cursor: pointer;
	}
	.step-row:not(:disabled):hover {
		background: rgba(255, 255, 255, 0.7);
	}
	.step-row.current {
		background: #fff;
	}
	.mark {
		width: 28px;
		height: 28px;
		flex: none;
		border-radius: 50%;
		display: flex;
		align-items: center;
		justify-content: center;
		font: 600 13px var(--mono);
		background: #fff;
		color: var(--muted);
		border: 1.5px solid var(--line-input);
	}
	.current .mark {
		background: var(--red);
		border-color: var(--red);
		color: #fff;
	}
	.past .mark {
		background: var(--blue);
		border-color: var(--blue);
		color: #fff;
	}
	.step-text {
		display: flex;
		flex-direction: column;
		gap: 2px;
	}
	.step-label {
		font-size: 15px;
		font-weight: 600;
		color: var(--muted);
	}
	.current .step-label,
	.past .step-label {
		color: var(--navy);
	}
	.step-sub {
		font-size: 12.5px;
		color: var(--muted);
	}
	.notice {
		border: 1px solid var(--line);
		background: #fff;
		border-radius: var(--radius-md);
		padding: 16px;
		font-size: 13.5px;
		line-height: 1.5;
		color: var(--muted);
	}
	@media (max-width: 900px) {
		aside {
			position: static;
			max-width: none;
		}
		.step-list {
			display: none;
		}
		.notice {
			display: none;
		}
	}

	/* Card */
	.card {
		flex: 999 1 520px;
		min-width: 0;
		background: #fff;
		border: 1px solid var(--line);
		border-radius: var(--radius-lg);
		overflow: hidden;
		scroll-margin-top: 16px;
	}
	.progress {
		height: 4px;
		background: var(--line-soft);
	}
	.progress div {
		height: 100%;
		background: var(--red);
		transition: width 0.3s;
	}
	.card-body {
		padding: clamp(24px, 4vw, 48px);
	}
	.steps-form {
		display: flex;
		flex-direction: column;
		gap: 32px;
	}
	.step-head {
		display: flex;
		flex-direction: column;
		gap: 8px;
	}
	.step-count {
		font: 500 12.5px var(--mono);
		color: var(--muted);
	}
	h2 {
		font-size: clamp(26px, 3vw, 34px);
		letter-spacing: -0.03em;
		line-height: 1.1;
	}
	.step-head p {
		font-size: 15.5px;
		color: var(--muted);
		line-height: 1.55;
	}

	/* Fields */
	.grid {
		display: grid;
		gap: 18px;
	}
	.g200 {
		grid-template-columns: repeat(auto-fit, minmax(min(100%, 200px), 1fr));
	}
	.g220 {
		grid-template-columns: repeat(auto-fit, minmax(min(100%, 220px), 1fr));
	}
	.g240 {
		grid-template-columns: repeat(auto-fit, minmax(min(100%, 240px), 1fr));
	}
	.field {
		display: flex;
		flex-direction: column;
		gap: 8px;
		min-width: 0;
	}
	.label {
		font-size: 14px;
		font-weight: 600;
	}
	.label-note {
		font-weight: 400;
		color: var(--muted);
	}
	.req {
		color: var(--red);
	}
	.field input,
	.field select {
		height: 50px;
		padding: 0 14px;
		border-radius: var(--radius-sm);
		border: 1.5px solid var(--line-input);
		font-size: 16px;
		background: var(--field);
		color: var(--navy);
		width: 100%;
		min-width: 0;
	}
	.field select {
		padding: 0 12px;
		background: #fff;
	}
	.field input:disabled {
		color: var(--muted);
		background: var(--line-soft);
	}
	.same-address {
		display: inline-flex;
		align-items: center;
		gap: 10px;
		align-self: flex-start;
		font-size: 14.5px;
		cursor: pointer;
	}
	.same-address input {
		width: 20px;
		height: 20px;
		margin: 0;
		accent-color: var(--blue);
		cursor: pointer;
	}
	.field input.white {
		background: #fff;
	}
	.mono-input {
		font: 500 16px var(--mono) !important;
		letter-spacing: 0.06em;
	}
	.field .invalid,
	.invalid {
		border-color: var(--red) !important;
	}
	.field-error {
		font-size: 13px;
		color: var(--red);
	}
	.hint {
		font-size: 13.5px;
		color: var(--muted);
		line-height: 1.55;
	}
	.group {
		display: flex;
		flex-direction: column;
		gap: 10px;
	}
	.chips {
		display: flex;
		flex-wrap: wrap;
		gap: 8px;
	}
	.chip {
		font: 600 15px var(--sans);
		padding: 11px 16px;
		border-radius: var(--radius-sm);
		cursor: pointer;
		border: 1.5px solid var(--line-input);
		background: #fff;
		color: var(--navy);
	}
	.chip.on {
		background: var(--blue);
		border-color: var(--blue);
		color: #fff;
	}

	/* Step 0 */
	.cats {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(min(100%, 260px), 1fr));
		gap: 16px;
	}
	.cat {
		text-align: left;
		cursor: pointer;
		border-radius: var(--radius-md);
		padding: 24px;
		border: 2px solid var(--line);
		background: #fff;
		display: flex;
		flex-direction: column;
		gap: 16px;
		color: var(--navy);
	}
	.cat.on {
		border-color: var(--blue);
		background: #f3f5fb;
	}
	.cat-top {
		display: flex;
		justify-content: space-between;
		align-items: center;
		width: 100%;
	}
	.cat-tag {
		font: 500 11.5px var(--mono);
		letter-spacing: 0.1em;
		color: var(--muted);
	}
	.radio {
		width: 22px;
		height: 22px;
		border-radius: 50%;
		border: 2px solid var(--line);
		display: flex;
		align-items: center;
		justify-content: center;
	}
	.radio span {
		width: 10px;
		height: 10px;
		border-radius: 50%;
	}
	.cat.on .radio {
		border-color: var(--blue);
	}
	.cat.on .radio span {
		background: var(--blue);
	}
	.cat-name {
		font-size: 24px;
		font-weight: 700;
		letter-spacing: -0.02em;
	}
	.cat-points {
		display: flex;
		flex-direction: column;
		gap: 8px;
		font-size: 14.5px;
		color: var(--text-2);
		line-height: 1.4;
	}
	.cat-points > span {
		display: flex;
		gap: 8px;
	}
	.dash {
		color: var(--red);
	}

	/* Step 2 */
	.bank-box {
		border: 1px solid var(--line);
		border-radius: var(--radius-md);
		padding: 22px;
		display: flex;
		flex-direction: column;
		gap: 18px;
		background: var(--field);
	}
	.bank-head {
		display: flex;
		flex-direction: column;
		gap: 4px;
	}
	.bank-title {
		font-size: 16px;
		font-weight: 700;
	}
	.bank-sub {
		font-size: 13.5px;
		color: var(--muted);
	}

	/* Step 3 */
	.plans {
		display: flex;
		flex-direction: column;
		gap: 12px;
	}
	.plan {
		border: 1.5px solid var(--line);
		border-radius: var(--radius-md);
		overflow: hidden;
		background: #fff;
	}
	.plan.on {
		border-color: var(--blue);
	}
	.plan-toggle {
		width: 100%;
		display: flex;
		align-items: center;
		gap: 14px;
		padding: 18px 20px;
		border: 0;
		background: #fff;
		cursor: pointer;
		text-align: left;
		color: var(--navy);
	}
	.plan.on .plan-toggle {
		background: #f3f5fb;
	}
	.box {
		width: 24px;
		height: 24px;
		flex: none;
		border-radius: var(--radius-xs);
		border: 2px solid var(--line);
		background: #fff;
		color: #fff;
		display: flex;
		align-items: center;
		justify-content: center;
		font-size: 14px;
		font-weight: 700;
	}
	.plan.on .box {
		border-color: var(--blue);
		background: var(--blue);
	}
	.plan-text {
		flex: 1;
		display: flex;
		flex-direction: column;
		gap: 2px;
	}
	.plan-title {
		font-size: 17px;
		font-weight: 700;
	}
	.plan-sub {
		font-size: 13.5px;
		color: var(--muted);
	}
	.plan-req {
		font: 500 11.5px var(--mono);
		color: var(--muted);
		text-align: right;
	}
	.plan-body {
		padding: 20px 20px 22px;
		display: flex;
		flex-direction: column;
		gap: 16px;
		border-top: 1px solid var(--line-soft);
	}
	.money {
		display: flex;
		align-items: center;
		height: 50px;
		border-radius: var(--radius-sm);
		border: 1.5px solid var(--line-input);
		background: var(--field);
		padding: 0 14px;
		gap: 8px;
	}
	.money > span {
		color: var(--muted);
		font-weight: 600;
	}
	.field .money input {
		flex: 1;
		height: auto;
		border: 0;
		padding: 0;
		background: transparent;
		font: 500 16px var(--mono);
		outline: none;
	}
	.money:focus-within {
		outline: 2px solid var(--blue);
		outline-offset: 1px;
	}
	.words {
		font-size: 13px;
		color: var(--muted);
	}
	.estimate {
		display: flex;
		flex-wrap: wrap;
		justify-content: space-between;
		gap: 12px;
		background: var(--navy);
		color: #aeb9d6;
		border-radius: var(--radius-sm);
		padding: 16px 18px;
		font-size: 14px;
	}
	.estimate-value {
		font: 500 17px var(--mono);
		color: #7fe0b0;
	}
	.plan-note {
		font-size: 13px;
		line-height: 1.5;
		color: var(--muted);
	}

	/* Step 5 */
	.summary {
		margin: 0;
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(min(100%, 180px), 1fr));
		gap: 1px;
		background: var(--line);
		border: 1px solid var(--line);
		border-radius: var(--radius-md);
		overflow: hidden;
	}
	.summary > div {
		background: var(--field);
		padding: 14px 16px;
		display: flex;
		flex-direction: column;
		gap: 4px;
	}
	.summary dt {
		font-size: 12.5px;
		color: var(--muted);
	}
	.summary dd {
		margin: 0;
		font-size: 15px;
		font-weight: 600;
		overflow-wrap: anywhere;
	}
	.declare {
		display: grid;
		grid-template-columns: 150px minmax(0, 1fr);
		gap: 24px;
		align-items: start;
	}
	@media (max-width: 520px) {
		.declare {
			grid-template-columns: 1fr;
		}
		.photo-col {
			max-width: 150px;
		}
	}
	.photo-col {
		display: flex;
		flex-direction: column;
		gap: 8px;
	}
	.photo {
		aspect-ratio: 3 / 4;
		border-radius: var(--radius-sm);
		border: 1.5px dashed #b8bdc9;
		background: repeating-linear-gradient(135deg, #f1f2f5 0 8px, #f7f7f9 8px 16px);
		background-size: cover;
		background-position: center;
		display: flex;
		align-items: center;
		justify-content: center;
		text-align: center;
		cursor: pointer;
		overflow: hidden;
		position: relative;
		font: 500 12px var(--mono);
		color: var(--muted);
		padding: 10px;
	}
	.photo:focus-within {
		outline: 2px solid var(--blue);
		outline-offset: 2px;
	}
	.photo input {
		position: absolute;
		opacity: 0;
		inset: 0;
		cursor: pointer;
	}
	.statements {
		display: flex;
		flex-direction: column;
		gap: 14px;
		font-size: 15px;
		line-height: 1.6;
		color: var(--text-2);
	}
	.statements b {
		color: var(--navy);
	}
	.check {
		display: flex;
		gap: 12px;
		align-items: flex-start;
		text-align: left;
		border: 0;
		background: transparent;
		padding: 0;
		cursor: pointer;
		font: 400 14.5px/1.5 var(--sans);
		color: var(--navy);
	}
	.check .box {
		width: 22px;
		height: 22px;
		border-radius: var(--radius-xs);
		margin-top: 1px;
		border-color: #b8bdc9;
		font-size: 13px;
	}
	.check .box.on {
		border-color: var(--blue);
		background: var(--blue);
	}
	.check.invalid .box {
		border-color: var(--red);
	}
	.signature {
		max-width: 420px;
	}
	.field.signature input {
		height: 56px;
		font: italic 500 22px Georgia, serif;
		color: var(--blue);
	}

	/* Alerts & actions */
	.alert {
		background: #fdecec;
		color: var(--red-dark);
		border-radius: var(--radius-sm);
		padding: 12px 16px;
		font-size: 14.5px;
		font-weight: 500;
	}
	.actions {
		display: flex;
		justify-content: space-between;
		align-items: center;
		gap: 12px;
		border-top: 1px solid var(--line-soft);
		padding-top: 24px;
		flex-wrap: wrap;
	}
	.back {
		background: transparent;
		border: 0;
		font: 600 15px var(--sans);
		color: var(--blue);
		cursor: pointer;
		padding: 12px 4px;
	}
	.back.hidden {
		visibility: hidden;
	}

	.btn {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		border-radius: var(--radius-sm);
		font: 600 15px var(--sans);
		cursor: pointer;
		padding: 14px 22px;
		transition: background-color 0.15s;
	}
	.btn-red {
		background: var(--red);
		color: #fff;
		border: 0;
		padding: 16px 28px;
		font-size: 16px;
	}
	.btn-red:hover:not(:disabled) {
		background: var(--red-dark);
	}
	.btn-red:disabled {
		opacity: 0.7;
		cursor: progress;
	}
	.btn-blue {
		background: var(--blue);
		color: #fff;
	}
	.btn-blue:hover {
		background: var(--navy);
		color: #fff;
	}
	.btn-ghost {
		background: #fff;
		border: 1px solid var(--line-input);
		color: var(--navy);
	}

	.loading {
		color: var(--muted);
		font-size: 15px;
	}
	.step-top {
		display: flex;
		justify-content: space-between;
		align-items: center;
		gap: 12px;
	}
	.link-btn {
		background: transparent;
		border: 0;
		padding: 4px 0;
		font: 600 14px var(--sans);
		color: var(--blue);
		cursor: pointer;
	}
	.link-btn:hover {
		color: var(--red);
	}
	.link-btn.danger {
		color: var(--red);
	}

	/* Resume */
	.resume {
		display: flex;
		flex-direction: column;
		gap: 24px;
		align-items: flex-start;
	}
	.drafts {
		list-style: none;
		margin: 0;
		padding: 0;
		width: 100%;
		display: flex;
		flex-direction: column;
		gap: 12px;
	}
	.draft {
		display: flex;
		flex-wrap: wrap;
		justify-content: space-between;
		align-items: center;
		gap: 16px;
		border: 1.5px solid var(--line);
		border-radius: var(--radius-md);
		padding: 18px 20px;
	}
	.draft-info {
		display: flex;
		flex-direction: column;
		gap: 4px;
		min-width: 0;
	}
	.draft-name {
		font-size: 17px;
		font-weight: 700;
	}
	.draft-meta {
		font-size: 13.5px;
		color: var(--muted);
	}
	.draft-actions {
		display: flex;
		align-items: center;
		gap: 16px;
	}

	/* Done */
	.done {
		display: flex;
		flex-direction: column;
		gap: 22px;
		align-items: flex-start;
		padding: 24px 0;
	}
	.tick {
		width: 64px;
		height: 64px;
		border-radius: 50%;
		background: #e5f6ee;
		color: var(--green);
		display: flex;
		align-items: center;
		justify-content: center;
		font-size: 30px;
		font-weight: 700;
	}
	.done h2 {
		font-size: clamp(28px, 3.4vw, 40px);
	}
	.done p {
		font-size: 17px;
		line-height: 1.6;
		color: var(--text-2);
		max-width: 560px;
	}
	.ref {
		font-family: var(--mono);
		color: var(--blue);
	}
	.done-actions {
		display: flex;
		flex-wrap: wrap;
		gap: 12px;
	}
</style>
