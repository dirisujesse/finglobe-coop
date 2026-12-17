<script lang="ts">
	/**
	 * A printable membership application form, for people who would rather apply on paper.
	 * It asks for the same details as the online application (the option lists come from the
	 * shared registration model), laid out for A4. The PDF offered for download
	 * (static/finglobe-membership-form.pdf) is printed from this page: run `npm run form:pdf`
	 * after changing it.
	 */
	import Logo from '@finglobe/shared/components/Logo.svelte';
	import Seo from '#lib/components/Seo.svelte';
	import { SITE } from '@finglobe/shared/site.ts';
	import {
		CHANNELS,
		DECLARATIONS,
		INVESTMENT_TENURES,
		LIQUIDATION_OPTIONS,
		SAVINGS_TENURES,
		SOURCES
	} from '@finglobe/shared/registration.ts';

	const PDF = '/finglobe-membership-form.pdf';
	const local = (intl: string) => intl.replace(/^\+234(\d{3})(\d{3})(\d{4})$/, '0$1 $2 $3');
	const phones = SITE.phones.map(local).join(' · ');
	const a = SITE.address;
</script>

<!-- A labelled writing line. Every field on the form uses this, so all lines share one height. -->
{#snippet field(label: string, tall = false)}
	<div class="field" class:tall>
		<span class="lbl">{label}</span>
		<span class="write"></span>
	</div>
{/snippet}

{#snippet ticks(label: string, options: readonly string[])}
	<div class="ticks">
		<span class="ticks-label">{label}</span>
		{#each options as o (o)}<span class="tick"><span class="box"></span>{o}</span>{/each}
	</div>
{/snippet}

<Seo
	title="Membership application form (PDF) | FinGlobe Cooperative"
	description="Download and print the FinGlobe Cooperative membership application form if you would rather apply on paper."
	path="/register/form"
/>

<div class="toolbar no-print">
	<a href="/" aria-label="FinGlobe Cooperative — home"><Logo size={28} /></a>
	<div class="toolbar-actions">
		<a class="btn" href="/register">Apply online instead</a>
		<a class="btn primary" href={PDF} download>Download PDF</a>
		<button class="btn" type="button" onclick={() => print()}>Print</button>
	</div>
</div>

<div class="sheet">
	<header class="head">
		<div class="org">
			<Logo size={40} />
			<div>
				<b>{SITE.legalName}</b>
				<span>Registered in Edo State · No. {SITE.registrationNumber}</span>
				<span>{a.streetAddress}, {a.addressLocality}, {a.addressRegion}</span>
				<span>{phones} · {SITE.email}</span>
			</div>
		</div>
		<div class="photo">Affix a recent passport photograph</div>
	</header>

	<h1>Membership application form</h1>
	<p class="intro">
		Please write clearly in CAPITAL LETTERS and tick (✓) the boxes that apply. Fields marked * are required. You can also apply online at
		<b>finglobecoop.com/register</b>.
	</p>

	<section class="office">
		<h2>For official use only</h2>
		<div class="row four">
			{@render field('Date received')}
			{@render field('Member number')}
			{@render field('Approved by')}
			{@render field('Date approved')}
		</div>
	</section>

	<section>
		<h2><span>1</span> Membership category *</h2>
		<div class="cats">
			<div class="cat">
				<span class="box"></span>
				<div>
					<b>Investor</b> (nominal member)
					<small>Fixed 10% p.a. on investments. No registration fee, monthly savings or shareholding required.</small>
				</div>
			</div>
			<div class="cat">
				<span class="box"></span>
				<div>
					<b>Cooperator</b> (active member)
					<small>Registration fee ₦5,000. Monthly savings from ₦20,000 and shareholding from ₦3,000,000. Voting rights and AGM-approved returns.</small>
				</div>
			</div>
		</div>
	</section>

	<section>
		<h2><span>2</span> Personal details</h2>
		<div class="stack">
			<div class="row three">
				{@render field('Surname *')}
				{@render field('First name *')}
				{@render field('Other names')}
			</div>
			{@render field('Residential address *')}
			{@render field('Residential address (continued)')}
			<div class="row three">
				{@render field('Email address *')}
				{@render field('WhatsApp number *')}
				{@render field('Other phone')}
			</div>
			{@render ticks('Preferred way to contact you:', CHANNELS)}
		</div>
	</section>

	<section class="keep">
		<h2><span>3</span> Source of funds and bank account</h2>
		<div class="stack">
			{@render ticks('Source of funds * (tick all that apply):', SOURCES)}
			{@render field('Other source of funds (please state)')}
			<div class="row bank">
				{@render field('Bank name *')}
				<div class="field acct">
					<span class="lbl">Account number (NUBAN) *</span>
					<span class="digits">{#each Array(10) as _, i (i)}<span></span>{/each}</span>
				</div>
			</div>
			{@render field('Account name *')}
			<p class="note">Payouts are made only to this account.</p>
		</div>
	</section>

	<section>
		<h2><span>4</span> Next of kin</h2>
		<div class="stack">
			<div class="row two">
				{@render field('Full name *')}
				{@render field('Relationship (e.g. spouse, parent, sibling)')}
			</div>
			{@render field('Address * (or write “Same as mine”)')}
			<div class="row two">
				{@render field('Phone number *')}
				{@render field('Email address')}
			</div>
		</div>
	</section>

	<section>
		<h2><span>5</span> Your plan</h2>
		<p class="note lead">Choose one or more. Cooperators must include monthly savings.</p>

		<div class="plan">
			<div class="plan-title"><span class="box"></span><b>Investment</b> · lump sum at a fixed 10% per annum</div>
			<div class="stack">
				<div class="row two">
					{@render field('Amount (₦)')}
					{@render field('Commencement date')}
				</div>
				{@render field('Amount in words')}
				{@render ticks('Tenure:', INVESTMENT_TENURES)}
				{@render ticks('Liquidation:', LIQUIDATION_OPTIONS)}
				<p class="note">
					Liquidation within 24 working hours on written request to {SITE.email}. Liquidating before maturity attracts a 15% charge on accrued
					interest only.
				</p>
			</div>
		</div>

		<div class="plan">
			<div class="plan-title"><span class="box"></span><b>Monthly savings</b> · from ₦20,000 a month</div>
			<div class="stack">
				<div class="row two">
					{@render field('Monthly amount (₦, min 20,000)')}
					{@render field('Commencement date')}
				</div>
				{@render field('Amount in words')}
				{@render ticks('Tenure:', SAVINGS_TENURES)}
				{@render ticks('Liquidation:', LIQUIDATION_OPTIONS)}
				<p class="note">Savings liquidated before maturity attract a 15% charge on accrued interest only, per FinGlobe bye-laws.</p>
			</div>
		</div>

		<div class="plan">
			<div class="plan-title"><span class="box"></span><b>Shareholding</b> · Cooperators only, from ₦3,000,000</div>
			<div class="stack">
				<div class="row two">
					{@render field('Amount (₦, min 3,000,000)')}
					{@render field('Commencement date')}
				</div>
				{@render field('Amount in words')}
				<p class="note">Dividends are variable, based on annual performance and approved at the AGM. Share sales are processed within three months.</p>
			</div>
		</div>
	</section>

	<section class="keep">
		<h2><span>6</span> Declaration *</h2>
		<p class="note lead">Tick each statement to confirm it.</p>
		<ul class="decl">
			{#each DECLARATIONS as d (d)}<li><span class="box"></span>{d}</li>{/each}
		</ul>
		<div class="row sign">
			{@render field('Signature', true)}
			{@render field('Full name', true)}
			{@render field('Date', true)}
		</div>
	</section>

	<section class="return">
		<h2>Returning this form</h2>
		<p>
			Bring the completed form, with your passport photograph attached, to <b>{a.streetAddress}, {a.addressLocality}</b>, or email a clear scan
			or photo of every page to <b>{SITE.email}</b>. Questions? Call {phones}.
		</p>
	</section>
</div>

<style>
	:global(body) {
		background: #eef0f3;
	}
	.toolbar {
		position: sticky;
		top: 0;
		z-index: 5;
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 12px;
		flex-wrap: wrap;
		padding: 10px 16px;
		background: #fff;
		border-bottom: 1px solid var(--line);
	}
	.toolbar-actions {
		display: flex;
		gap: 8px;
		flex-wrap: wrap;
	}
	.btn {
		display: inline-flex;
		align-items: center;
		padding: 8px 14px;
		border-radius: var(--radius-sm);
		border: 1px solid var(--line);
		background: #fff;
		color: var(--navy);
		font: 600 14px var(--sans);
		cursor: pointer;
		text-decoration: none;
	}
	.btn.primary {
		background: var(--red);
		border-color: var(--red);
		color: #fff;
	}

	/* An A4 sheet on screen; the same layout prints across three pages. */
	.sheet {
		--ink: #14171f;
		--rule: #8b93a3;
		--soft: #d5d9e2;
		--muted-ink: #5a6275;
		/* One writing-line height and one gap between fields, used everywhere. */
		--write: 7mm;
		--gap: 3.5mm;
		width: min(210mm, 100% - 24px);
		margin: 20px auto 48px;
		background: #fff;
		color: var(--ink);
		padding: 14mm;
		box-shadow: 0 10px 40px -20px rgba(14, 27, 61, 0.35);
		font-size: 10.5pt;
		line-height: 1.4;
	}
	.head {
		display: flex;
		justify-content: space-between;
		gap: 16px;
		align-items: flex-start;
		border-bottom: 2px solid var(--navy);
		padding-bottom: 12px;
	}
	.org {
		display: flex;
		gap: 12px;
		align-items: flex-start;
	}
	.org div {
		display: flex;
		flex-direction: column;
		gap: 2px;
		font-size: 9pt;
		color: #3d4456;
	}
	.org b {
		font-size: 11.5pt;
		color: var(--navy);
	}
	.photo {
		flex: none;
		width: 32mm;
		height: 38mm;
		border: 1px dashed var(--rule);
		display: grid;
		place-items: center;
		text-align: center;
		font-size: 8pt;
		color: var(--muted-ink);
		padding: 6px;
	}
	h1 {
		margin: 16px 0 4px;
		font-size: 17pt;
		letter-spacing: -0.01em;
		color: var(--navy);
	}
	.intro {
		margin: 0;
		font-size: 9.5pt;
		color: #3d4456;
	}
	section {
		margin-top: 8mm;
	}
	/* Sections may run onto the next page, but never split a heading from what follows it,
	   a row of fields, a plan, or the declaration. */
	.keep,
	.row,
	.field,
	.ticks,
	.cats,
	.office,
	.return {
		break-inside: avoid;
	}
	h2 {
		break-after: avoid;
	}
	h2 {
		display: flex;
		align-items: center;
		gap: 8px;
		margin: 0 0 4mm;
		font-size: 11pt;
		color: var(--navy);
		text-transform: uppercase;
		letter-spacing: 0.04em;
		border-bottom: 1px solid var(--soft);
		padding-bottom: 5px;
	}
	h2 span {
		display: inline-grid;
		place-items: center;
		width: 19px;
		height: 19px;
		border-radius: 50%;
		background: var(--navy);
		color: #fff;
		font-size: 9pt;
		letter-spacing: 0;
	}

	/* Layout: a vertical stack of rows, each row a grid of fields. */
	.stack {
		display: grid;
		gap: var(--gap);
	}
	.row {
		display: grid;
		gap: var(--gap);
		align-items: end;
	}
	.two {
		grid-template-columns: 1fr 1fr;
	}
	.three {
		grid-template-columns: repeat(3, 1fr);
	}
	.four {
		grid-template-columns: repeat(4, 1fr);
	}
	.bank {
		grid-template-columns: 1fr auto;
	}
	.sign {
		grid-template-columns: 1.3fr 1.3fr 0.8fr;
		margin-top: 5mm;
	}

	/* A field: a light box with its label in the top corner and room to write below it,
	   so each label clearly belongs to its own space. */
	.field {
		display: flex;
		flex-direction: column;
		min-width: 0;
		border: 1px solid var(--rule);
		border-radius: 3px;
		padding: 1.2mm 2.5mm 0;
	}
	.lbl {
		font-size: 8.5pt;
		line-height: 1.2;
		color: var(--muted-ink);
	}
	.write {
		display: block;
		height: var(--write);
	}
	.tall .write {
		height: calc(var(--write) * 1.7);
	}
	/* The account number: the same box, divided into ten cells. */
	.field.acct {
		padding-bottom: 0;
	}
	.digits {
		display: flex;
		height: var(--write);
		margin: 1mm -2.5mm 0;
		border-top: 1px solid var(--rule);
	}
	.digits span {
		flex: 1 0 7mm;
		height: 100%;
		border-left: 1px solid var(--rule);
	}
	.digits span:first-child {
		border-left: 0;
	}

	.box {
		display: inline-block;
		flex: none;
		width: 3.8mm;
		height: 3.8mm;
		border: 1px solid var(--ink);
		border-radius: 1px;
		margin-right: 6px;
		vertical-align: -2px;
	}
	.ticks {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 2.5mm 6mm;
		font-size: 9.5pt;
	}
	.ticks-label {
		font-weight: 600;
	}
	.tick {
		white-space: nowrap;
	}

	.cats {
		display: grid;
		grid-template-columns: 1fr 1fr;
		gap: var(--gap);
	}
	.cat {
		display: flex;
		gap: 4px;
		border: 1px solid var(--soft);
		border-radius: 4px;
		padding: 4mm;
	}
	.cat .box {
		margin-top: 3px;
	}
	.cat small {
		display: block;
		font-size: 8.5pt;
		color: var(--muted-ink);
		margin-top: 3px;
	}
	.plan {
		border: 1px solid var(--soft);
		border-radius: 4px;
		padding: 4mm 5mm 5mm;
		margin-top: 4.5mm;
		break-inside: avoid;
	}
	.plan-title {
		font-size: 10.5pt;
		margin-bottom: 4mm;
	}
	.note {
		margin: 0;
		font-size: 8.5pt;
		color: var(--muted-ink);
	}
	.note.lead {
		margin-top: -1mm;
	}
	.decl {
		list-style: none;
		padding: 0;
		margin: 4mm 0 0;
		display: grid;
		gap: 3mm;
		font-size: 9.5pt;
	}
	.decl li {
		display: flex;
		align-items: flex-start;
	}
	.decl .box {
		margin-top: 2px;
	}
	.return p {
		margin: 0;
		font-size: 9.5pt;
	}
	.office {
		border: 1px solid var(--rule);
		padding: 4mm 5mm 5mm;
		background: #f6f7f9;
	}

	@media (max-width: 640px) {
		.sheet {
			padding: 18px 14px;
		}
		.three,
		.four,
		.cats,
		.sign,
		.bank {
			grid-template-columns: 1fr;
		}
		.head {
			flex-direction: column-reverse;
		}
		.digits span {
			width: 7vw;
		}
	}

	@page {
		size: A4;
		margin: 13mm 14mm;
	}
	@media print {
		:global(body) {
			background: #fff;
		}
		.no-print {
			display: none !important;
		}
		.sheet {
			width: auto;
			margin: 0;
			box-shadow: none;
			padding: 0;
		}
	}
</style>
