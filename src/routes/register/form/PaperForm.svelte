<script lang="ts">
	/**
	 * A printable application form, for people who would rather apply on paper. There is one
	 * for each category (Investor and Cooperator), each asking only what applies to it; the
	 * details and option lists match the online application. The downloadable PDFs in static/
	 * are printed from these pages: run `npm run form:pdf` after changing them.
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
	import { FORMS, type FormKind } from './forms.ts';

	let { kind }: { kind: FormKind } = $props();
	const form = $derived(FORMS[kind]);

	const local = (intl: string) => intl.replace(/^\+234(\d{3})(\d{3})(\d{4})$/, '0$1 $2 $3');
	const phones = SITE.phones.map(local).join(' · ');
	const a = SITE.address;
	const b = SITE.branchOffice;

	type Plan = 'investment' | 'savings' | 'shares';
	const PLANS: Record<FormKind, { plan: Plan; tag: string }[]> = {
		investor: [
			{ plan: 'investment', tag: 'Required' },
			{ plan: 'savings', tag: 'Optional' }
		],
		cooperator: [
			{ plan: 'savings', tag: 'Required' },
			{ plan: 'shares', tag: 'Required' },
			{ plan: 'investment', tag: 'Optional' }
		]
	};
</script>

{#snippet investment(tag: string)}
	<div class="plan">
		<div class="plan-title"><span class="box"></span><b>Investment</b> · lump sum at a fixed 10% per annum{#if tag}<i>{tag}</i>{/if}</div>
		<div class="grid two">
			<div class="line"><span class="lbl">Amount (₦)</span></div>
			<div class="line"><span class="lbl">Commencement date</span></div>
		</div>
		<div class="line"><span class="lbl">Amount in words</span></div>
		<div class="ticks">
			<span class="ticks-label">Tenure:</span>
			{#each INVESTMENT_TENURES as t (t)}<span class="tick"><span class="box"></span>{t}</span>{/each}
		</div>
		<div class="ticks">
			<span class="ticks-label">Liquidation:</span>
			{#each LIQUIDATION_OPTIONS as o (o)}<span class="tick"><span class="box"></span>{o}</span>{/each}
		</div>
		<p class="note">
			Liquidation within 24 working hours on written request to {SITE.email}. Liquidating before maturity attracts a 15% charge on accrued interest
			only.
		</p>
	</div>
{/snippet}

{#snippet savings(tag: string)}
	<div class="plan">
		<div class="plan-title"><span class="box"></span><b>Monthly savings</b> · from ₦20,000 a month{#if tag}<i>{tag}</i>{/if}</div>
		<div class="grid two">
			<div class="line"><span class="lbl">Monthly amount (₦, min 20,000)</span></div>
			<div class="line"><span class="lbl">Commencement date</span></div>
		</div>
		<div class="line"><span class="lbl">Amount in words</span></div>
		<div class="ticks">
			<span class="ticks-label">Tenure:</span>
			{#each SAVINGS_TENURES as t (t)}<span class="tick"><span class="box"></span>{t}</span>{/each}
		</div>
		<div class="ticks">
			<span class="ticks-label">Liquidation:</span>
			{#each LIQUIDATION_OPTIONS as o (o)}<span class="tick"><span class="box"></span>{o}</span>{/each}
		</div>
		<p class="note">Savings liquidated before maturity attract a 15% charge on accrued interest only, per FinGlobe bye-laws.</p>
	</div>
{/snippet}

{#snippet shares(tag: string)}
	<div class="plan">
		<div class="plan-title"><span class="box"></span><b>Shareholding</b> · own a stake, vote and share in profits{#if tag}<i>{tag}</i>{/if}</div>
		<div class="grid two">
			<div class="line"><span class="lbl">Amount (₦, min 3,000,000)</span></div>
			<div class="line"><span class="lbl">Commencement date</span></div>
		</div>
		<div class="line"><span class="lbl">Amount in words</span></div>
		<p class="note">Dividends are variable, based on annual performance and approved at the AGM. Share sales are processed within three months.</p>
	</div>
{/snippet}

<Seo title="{form.title} (PDF) | FinGlobe Cooperative" description={form.description} path={form.path} />

<div class="toolbar no-print">
	<a href="/" aria-label="FinGlobe Cooperative — home"><Logo size={28} /></a>
	<div class="toolbar-actions">
		<a class="btn" href="/register/form">All paper forms</a>
		<a class="btn" href="/register?cat={form.category}">Apply online instead</a>
		<a class="btn primary" href={form.pdf} download>Download PDF</a>
		<button class="btn" type="button" onclick={() => print()}>Print</button>
	</div>
</div>

<div class="sheet">
	<header class="head">
		<div class="org">
			<Logo size={40} />
			<div>
				<b>{SITE.legalName}</b>
				<i class="motto">{SITE.motto}</i>
				<span>Registered in Edo State · No. {SITE.registrationNumber}</span>
				<span><em>Head office:</em> {a.streetAddress}, {a.addressLocality}, {a.addressRegion}</span>
				<span><em>Branch office:</em> {b.streetAddress}, {b.addressLocality}, {b.addressRegion}</span>
				<span>{phones} · {SITE.email}</span>
			</div>
		</div>
		<div class="photo">Affix a recent passport photograph</div>
	</header>

	<h1>{form.title}</h1>
	<p class="intro">
		Please write clearly in CAPITAL LETTERS and tick (✓) the boxes that apply. Fields marked * are required. You can also apply online at
		<b>finglobecoop.com/register</b>.
	</p>
	<div class="terms">
		<b>{form.category}</b> ({form.status})
		<span>{form.terms}</span>
	</div>

	<section>
		<h2><span>1</span> Personal details</h2>
		<div class="grid three">
			<div class="line"><span class="lbl">Surname *</span></div>
			<div class="line"><span class="lbl">First name *</span></div>
			<div class="line"><span class="lbl">Other names</span></div>
		</div>
		<div class="line"><span class="lbl">Residential address *</span></div>
		<div class="line"></div>
		<div class="grid three">
			<div class="line"><span class="lbl">Email address *</span></div>
			<div class="line"><span class="lbl">WhatsApp number *</span></div>
			<div class="line"><span class="lbl">Other phone</span></div>
		</div>
		<div class="ticks">
			<span class="ticks-label">Preferred way to contact you:</span>
			{#each CHANNELS as c (c)}<span class="tick"><span class="box"></span>{c}</span>{/each}
		</div>
	</section>

	<section>
		<h2><span>2</span> Source of funds and bank account</h2>
		<div class="ticks">
			<span class="ticks-label">Source of funds * (tick all that apply):</span>
			{#each SOURCES as s (s)}<span class="tick"><span class="box"></span>{s}</span>{/each}
		</div>
		<div class="line"><span class="lbl">Other source of funds (please state)</span></div>
		<div class="grid bank">
			<div class="line"><span class="lbl">Bank name *</span></div>
			<div class="line acct">
				<span class="lbl">Account number (NUBAN) *</span>
				<div class="digits">{#each Array(10) as _, i (i)}<span></span>{/each}</div>
			</div>
		</div>
		<div class="line"><span class="lbl">Account name *</span></div>
		<p class="note">Payouts will be made <b>ONLY</b> to this account.</p>
	</section>

	<section>
		<h2><span>3</span> Next of kin</h2>
		<div class="grid two">
			<div class="line"><span class="lbl">Full name *</span></div>
			<div class="line"><span class="lbl">Relationship (e.g. spouse, parent, sibling)</span></div>
		</div>
		<div class="line"><span class="lbl">Address * (or write “Same as mine”)</span></div>
		<div class="grid two">
			<div class="line"><span class="lbl">Phone number *</span></div>
			<div class="line"><span class="lbl">Email address</span></div>
		</div>
	</section>

	<section class="break">
		<h2><span>4</span> Your plan</h2>
		<p class="note">{form.planNote}</p>
		{#each PLANS[kind] as p (p.plan)}
			{#if p.plan === 'investment'}{@render investment(p.tag)}{:else if p.plan === 'savings'}{@render savings(p.tag)}{:else}{@render shares(p.tag)}{/if}
		{/each}
	</section>

	<section>
		<h2><span>5</span> Declaration *</h2>
		<p class="note">Tick each statement to confirm it.</p>
		<ul class="decl">
			{#each DECLARATIONS as d (d)}<li><span class="box"></span>{d}</li>{/each}
		</ul>
		<div class="grid sign">
			<div class="line tall"><span class="lbl">Signature</span></div>
			<div class="line tall"><span class="lbl">Full name</span></div>
			<div class="line tall"><span class="lbl">Date</span></div>
		</div>
	</section>

	<section class="return">
		<h2>Returning this form</h2>
		<p>
			Bring the completed form, with your passport photograph attached, to our head office at <b>{a.streetAddress}, {a.addressLocality}</b>,
			or our branch office at <b>{b.streetAddress}, {b.addressLocality}</b>, or email a clear scan or photo of every page to
			<b>{SITE.email}</b>. Questions? Call {phones}.
		</p>
	</section>

	<section class="office">
		<h2>For official use only</h2>
		<div class="grid four">
			<div class="line"><span class="lbl">Date received</span></div>
			<div class="line"><span class="lbl">Member number</span></div>
			<div class="line"><span class="lbl">Approved by</span></div>
			<div class="line"><span class="lbl">Date approved</span></div>
		</div>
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

	/* An A4 sheet on screen; the same layout prints edge to edge. */
	.sheet {
		--ink: #14171f;
		--rule: #8b93a3;
		width: min(210mm, 100% - 24px);
		margin: 20px auto 48px;
		background: #fff;
		color: var(--ink);
		padding: 14mm 14mm 12mm;
		box-shadow: 0 10px 40px -20px rgba(14, 27, 61, 0.35);
		font-size: 10.5pt;
		line-height: 1.35;
	}
	.head {
		display: flex;
		justify-content: space-between;
		gap: 16px;
		align-items: flex-start;
		border-bottom: 2px solid var(--navy);
		padding-bottom: 10px;
	}
	.org {
		display: flex;
		gap: 12px;
		align-items: flex-start;
	}
	.org div {
		display: flex;
		flex-direction: column;
		gap: 1px;
		font-size: 9pt;
		color: #3d4456;
	}
	.org b {
		font-size: 11.5pt;
		color: var(--navy);
	}
	.org .motto {
		font-size: 9.5pt;
		color: var(--red);
		margin-bottom: 2px;
	}
	.org em {
		font-style: normal;
		font-weight: 600;
		color: var(--ink);
	}
	.photo {
		flex: none;
		width: 30mm;
		height: 36mm;
		border: 1px dashed var(--rule);
		display: grid;
		place-items: center;
		text-align: center;
		font-size: 8pt;
		color: #5a6275;
		padding: 6px;
	}
	h1 {
		margin: 12px 0 2px;
		font-size: 16pt;
		letter-spacing: -0.01em;
		color: var(--navy);
	}
	.intro {
		margin: 0 0 6px;
		font-size: 9.5pt;
		color: #3d4456;
	}
	section {
		margin-top: 12px;
		break-inside: avoid;
	}
	h2 {
		display: flex;
		align-items: center;
		gap: 8px;
		margin: 0 0 6px;
		font-size: 11pt;
		color: var(--navy);
		text-transform: uppercase;
		letter-spacing: 0.04em;
		border-bottom: 1px solid #d5d9e2;
		padding-bottom: 3px;
	}
	h2 span {
		display: inline-grid;
		place-items: center;
		width: 18px;
		height: 18px;
		border-radius: 50%;
		background: var(--navy);
		color: #fff;
		font-size: 9pt;
		letter-spacing: 0;
	}
	.grid {
		display: grid;
		gap: 0 14px;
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
		margin-top: 8px;
	}
	/* A writing line with its label above it. */
	.line {
		min-height: 11mm;
		border-bottom: 1px solid var(--rule);
		display: flex;
		align-items: flex-start;
		padding-top: 2px;
	}
	.line.tall {
		min-height: 15mm;
	}
	.lbl {
		font-size: 8pt;
		color: #5a6275;
	}
	/* Same height as every other line; the boxes sit on the baseline where the rule would be. */
	.line.acct {
		flex-direction: column;
		justify-content: space-between;
		border-bottom: 0;
	}
	.digits {
		display: flex;
	}
	.digits span {
		width: 6.5mm;
		height: 6mm;
		border: 1px solid var(--rule);
		margin-left: -1px;
	}
	.box {
		display: inline-block;
		flex: none;
		width: 3.6mm;
		height: 3.6mm;
		border: 1px solid var(--ink);
		border-radius: 1px;
		margin-right: 5px;
		vertical-align: -2px;
	}
	.ticks {
		display: flex;
		flex-wrap: wrap;
		gap: 4px 14px;
		margin-top: 7px;
		font-size: 9.5pt;
	}
	.ticks-label {
		font-weight: 600;
	}
	.tick {
		white-space: nowrap;
	}
	/* The category's terms, in place of a "choose your category" question. */
	.terms {
		margin-top: 10px;
		padding: 8px 12px;
		border-left: 3px solid var(--red);
		background: #f6f7f9;
		font-size: 9.5pt;
	}
	.terms span {
		display: block;
		font-size: 8.5pt;
		color: #5a6275;
		margin-top: 2px;
	}
	.plan {
		border: 1px solid #d5d9e2;
		border-radius: 4px;
		padding: 8px 10px 10px;
		margin-top: 8px;
		break-inside: avoid;
	}
	.plan-title i {
		float: right;
		font-style: normal;
		font-size: 8pt;
		font-weight: 600;
		letter-spacing: 0.06em;
		text-transform: uppercase;
		color: #5a6275;
	}
	.plan-title {
		font-size: 10.5pt;
	}
	.note {
		margin: 4px 0 0;
		font-size: 8.5pt;
		color: #5a6275;
	}
	.decl {
		list-style: none;
		padding: 0;
		margin: 6px 0 0;
		display: grid;
		gap: 5px;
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
		padding: 8px 10px 10px;
		background: #f6f7f9;
	}

	@media (max-width: 640px) {
		.sheet {
			padding: 18px 14px;
		}
		.three,
		.four,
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
		margin: 11mm 13mm;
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
		.line {
			min-height: 10mm;
		}
		.line.tall {
			min-height: 14mm;
		}
		.break {
			break-before: page;
		}
	}
</style>
