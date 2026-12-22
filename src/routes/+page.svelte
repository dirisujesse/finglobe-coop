<script lang="ts">
	import { onMount } from 'svelte';
	import Logo from '@finglobe/shared/components/Logo.svelte';
	import Seo from '#lib/components/Seo.svelte';
	import { track } from '#lib/analytics.ts';
	import { SITE, absoluteUrl } from '@finglobe/shared/site.ts';
	import { formatNaira, INTEREST_RATE } from '@finglobe/shared/registration.ts';

	const presidentPhoto = '/images/president.jpg';

	// The hero headline rotates through the slogan, the tagline and the motto. The slogan is what is
	// rendered on the server (and stays put for anyone who prefers reduced motion).
	let headline = $state(0);
	onMount(() => {
		if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
		const id = setInterval(() => {
			if (!document.hidden) headline = (headline + 1) % 3;
		}, 7000);
		return () => clearInterval(id);
	});

	// Unfinished applications saved on this device (see #lib/drafts.ts)
	let draftCount = $state(0);
	onMount(async () => {
		try {
			const { countDrafts } = await import('#lib/drafts.ts');
			draftCount = await countDrafts();
		} catch {
			// IndexedDB unavailable: no reminder.
		}
	});

	/** schema.org description of the cooperative, so search engines can show its details directly. */
	const jsonLd = {
		'@context': 'https://schema.org',
		'@graph': [
			{
				'@type': 'FinancialService',
				'@id': `${SITE.url}/#organization`,
				name: SITE.name,
				legalName: SITE.legalName,
				alternateName: ['FinGlobe', 'FinGlobe MPCSL', 'FinGlobe Multi-Purpose Cooperative Society'],
				description:
					'A multipurpose cooperative society of academics and professionals in Benin City, Edo State, committed to prudent investment management and financial security. Funds are invested in short-term gilt-edged securities at a fixed 10% per annum, withdrawable within 24 working hours, and pooled for real estate and mortgage investment opportunities.',
				slogan: SITE.slogan,
				url: `${SITE.url}/`,
				logo: absoluteUrl('/icon-512.png'),
				image: absoluteUrl(SITE.ogImage),
				email: SITE.email,
				telephone: SITE.phones[0],
				foundingDate: SITE.foundingYear,
				identifier: { '@type': 'PropertyValue', name: 'Registration number (Edo State)', value: SITE.registrationNumber },
				address: { '@type': 'PostalAddress', ...SITE.address },
				department: {
					'@type': 'FinancialService',
					name: `${SITE.name} — Branch Office`,
					address: { '@type': 'PostalAddress', ...SITE.branchOffice },
					telephone: SITE.phones[0]
				},
				areaServed: { '@type': 'Country', name: 'Nigeria' },
				currenciesAccepted: 'NGN',
				knowsAbout: ['Cooperative society', 'Savings', 'Investment', 'Shareholding', 'Real estate', 'Mortgage advice'],
				contactPoint: [
					...SITE.phones.map((telephone) => ({
						'@type': 'ContactPoint',
						telephone,
						contactType: 'customer service',
						areaServed: 'NG',
						availableLanguage: 'English'
					})),
					{ '@type': 'ContactPoint', telephone: SITE.whatsapp, contactType: 'customer service', contactOption: 'WhatsApp' }
				],
				founder: { '@id': `${SITE.url}/#president` },
				employee: { '@id': `${SITE.url}/#president` }
			},
			{
				'@type': 'Person',
				'@id': `${SITE.url}/#president`,
				name: SITE.president.name,
				jobTitle: SITE.president.jobTitle,
				description: SITE.president.description,
				image: absoluteUrl(presidentPhoto),
				worksFor: { '@id': `${SITE.url}/#organization` },
				affiliation: { '@type': 'CollegeOrUniversity', name: 'University of Benin' }
			},
			{
				'@type': 'WebSite',
				'@id': `${SITE.url}/#website`,
				url: `${SITE.url}/`,
				name: SITE.name,
				inLanguage: 'en-NG',
				publisher: { '@id': `${SITE.url}/#organization` }
			}
		]
	};

	// Returns calculator
	let amount = $state(1_000_000);
	let months = $state(12);
	const interest = $derived((amount * INTEREST_RATE * months) / 12);
	let calculatorUsed = false;
	function usedCalculator() {
		if (calculatorUsed) return;
		calculatorUsed = true;
		track('calculator_use');
	}

	const benefits = [
		['Gilt-edged investments', 'Funds go into short-term, riskless financial-market securities.'],
		['Fixed 10% per annum', 'Predictable returns on every investment, agreed upfront.'],
		[
			'No non-performing loans',
			'Loans rarely exceed a member’s contributions and when they do, they are guaranteed solely by funds of guarantors who are also members of the cooperative, so defaults are self-covered.'
		],
		['Paid out in 24 hours', 'Full or part liquidation within 24 working hours of your request.'],
		['No hidden charges', 'Investors pay no registration, brokerage or shareholding fees.'],
		[
			'Free expert advice',
			'Investment, real-estate and mortgage consultations answered within 24 hours.'
		],
		[
			'Returns after every AGM',
			'Cooperators receive their share of returns immediately after the AGM.'
		],
		['Seamless share exit', 'Part or full sale of shareholding processed within three months.'],
		[
			'Real estate and mortgage',
			'Opportunity to participate in real estate and mortgage investments that may otherwise require substantial individual capital.'
		],
		['Monthly statements', 'Access to monthly financial statement of account.']
	];

	const investorRows = [
		['Status', 'Nominal'],
		['Registration fee', 'Exempt'],
		['Monthly savings', 'Not mandatory'],
		['Shareholding', 'Exempt'],
		['Investment', 'Yes'],
		['Dividend & voting', 'Exempt'],
		['Returns', 'Fixed, 10% p.a.']
	];

	const coopRows = [
		['Status', 'Active'],
		['Registration fee', formatNaira(SITE.registrationFee)],
		['Monthly savings', 'From ₦20,000'],
		['Shareholding', 'From ₦3,000,000'],
		['Investment', 'Optional'],
		['Dividend & voting', 'Yes, per bye-laws'],
		['Returns', 'Variable, AGM-approved']
	];

	const steps = [
		[
			'Choose your membership',
			'Investor for fixed returns, or Cooperator to save, hold shares and vote.'
		],
		['Apply online', 'Personal, financial and next-of-kin details in one short form.'],
		['Get verified', 'Our Executive Committee reviews and approves your application.'],
		['Fund & earn', 'Start your investment or savings plan and track your returns.']
	];

	const stats = [
		['2013', 'Registered and operating since'],
		['10%', 'Fixed annual return for investors'],
		['24 hrs', 'Full or part liquidation, working hours'],
		['₦0', 'Registration or brokerage fees for investors']
	];
</script>

<Seo
	title="FinGlobe Cooperative, Benin City | Fixed 10% Returns"
	description="Cooperating for financial security, investment and wealth creation. FinGlobe Cooperative, Benin City: a fixed 10% per annum on gilt-edged securities, withdrawals within 24 working hours, and pooled real estate and mortgage investment."
	path="/"
	{jsonLd}
/>

<div class="page">
	<header class="site-header">
		<div class="container header-inner">
			<a href="#top" class="brand" aria-label="FinGlobe Cooperative — home"><Logo /></a>
			<nav aria-label="Sections">
				<a href="#why">Why FinGlobe</a>
				<a href="#membership">Membership</a>
				<a href="#join">How to join</a>
				<a href="#president">Leadership</a>
				<a href="#contact">Contact</a>
			</nav>
			<a href="/register" class="btn btn-header">Become a member</a>
		</div>
		{#if draftCount}
			<div class="draft-bar" role="status">
				<div class="container draft-bar-inner">
					<span
						>You have {draftCount === 1 ? 'an unfinished application' : `${draftCount} unfinished applications`}
						on this device.</span
					>
					<a href="/register">Continue your application →</a>
				</div>
			</div>
		{/if}
	</header>

	<main>
		<section id="top" class="hero">
			<div class="hero-fade"></div>
			<div class="container hero-grid">
				<div class="hero-copy">
					<div class="badge">
						<span class="dot"></span>Registered in Edo State · No. 0094036
					</div>
					<h1 class="headline">
						<span class="line" class:on={headline === 0} aria-hidden={headline !== 0}
							>Cooperating for <span class="accent">Financial Security, Investment and Wealth Creation</span></span
						>
						<span class="line" class:on={headline === 1} aria-hidden={headline !== 1}
							>Steady wealth for people who <span class="accent">value integrity</span></span
						>
						<span class="line" class:on={headline === 2} aria-hidden={headline !== 2}
							>Where wealth creation and financial security <span class="accent">meet with integrity</span></span
						>
					</h1>
					<div class="lede">
						<p>
							FinGlobe is a multipurpose cooperative society of academics and professionals committed to
							prudent investment management and financial security. Your funds are invested in short-term
							gilt-edged securities, earn a fixed return of 10% per annum, and are available for
							withdrawal within 24 working hours of application.
						</p>
						<p>
							Additionally, we pool funds to facilitate real estate and mortgage investment opportunities
							for interested members, enabling them to participate in investments that may otherwise
							require substantial individual capital.
						</p>
					</div>
					<div class="cta-row">
						<a href="/register" class="btn btn-red btn-lg">Start your application <span aria-hidden="true">→</span></a>
						<a href="#membership" class="btn btn-outline btn-lg">Compare memberships</a>
					</div>
				</div>

				<div class="calc">
					<div class="ring ring-1"></div>
					<div class="ring ring-2"></div>
					<div class="calc-head">
						<span class="calc-title">RETURNS CALCULATOR</span>
						<span class="pill">10% p.a. fixed</span>
					</div>
					<div class="calc-amount">
						<label for="calc-amount">I want to invest</label>
						<output for="calc-amount" class="amount">{formatNaira(amount)}</output>
						<input
							id="calc-amount"
							type="range"
							min="100000"
							max="20000000"
							step="50000"
							bind:value={amount}
							onchange={usedCalculator}
						/>
						<div class="range-ends"><span>₦100k</span><span>₦20m</span></div>
					</div>
					<div class="calc-tenure">
						<span id="tenure-label">Tenure</span>
						<div class="tenures" role="radiogroup" aria-labelledby="tenure-label">
							{#each [3, 6, 12] as m (m)}
								<button
									type="button"
									role="radio"
									aria-checked={months === m}
									class:active={months === m}
									onclick={() => {
										months = m;
										usedCalculator();
									}}>{m} months</button
								>
							{/each}
						</div>
					</div>
					<div class="calc-results">
						<div>
							<div class="result-label">Interest earned</div>
							<div class="result-value green">+{formatNaira(interest)}</div>
						</div>
						<div>
							<div class="result-label">At maturity</div>
							<div class="result-value">{formatNaira(amount + interest)}</div>
						</div>
					</div>
					<p class="calc-note">
						Illustrative. Early liquidation attracts a 15% charge on accrued interest only — never on
						your principal.
					</p>
				</div>
			</div>

			<div class="container stats-wrap">
				<dl class="stats">
					{#each stats as [value, label] (value)}
						<div class="stat">
							<dt>{label}</dt>
							<dd>{value}</dd>
						</div>
					{/each}
				</dl>
			</div>
		</section>

		<section id="why" class="why">
			<div class="container why-grid">
				<div class="why-intro">
					<span class="eyebrow">WHY FINGLOBE</span>
					<h2>Built so your money is never at risk.</h2>
					<p>
						Loans to members rarely exceed what they’ve contributed, so defaults are covered by the
						borrower’s own savings. When they do, they are guaranteed solely by funds of guarantors who
						are also members of the cooperative. That simple rule means the cooperative carries no
						non-performing loans.
					</p>
				</div>
				<div class="benefits">
					{#each benefits as [title, desc], i (title)}
						<div class="benefit">
							<span class="num">{String(i + 1).padStart(2, '0')}</span>
							<h3>{title}</h3>
							<p>{desc}</p>
						</div>
					{/each}
				</div>
			</div>
		</section>

		<section id="membership" class="container membership">
			<div class="section-head">
				<span class="eyebrow">MEMBERSHIP</span>
				<h2>Two ways to belong.</h2>
				<p>
					Start as an Investor for fixed returns with no fees. Become a Cooperator to save, hold
					shares, vote and share in annual profits. Investors can upgrade once they meet the
					requirements.
				</p>
			</div>
			<div class="plans">
				<article class="plan">
					<div class="plan-head">
						<div>
							<div class="plan-tag">NOMINAL MEMBER</div>
							<h3>Investor</h3>
						</div>
						<div class="plan-figure">
							<div class="figure">10%</div>
							<div class="figure-sub">fixed p.a.</div>
						</div>
					</div>
					<dl class="rows">
						{#each investorRows as [k, v] (k)}
							<div class="row"><dt>{k}</dt><dd>{v}</dd></div>
						{/each}
					</dl>
					<a href="/register?cat=Investor" class="btn btn-plan">Apply as Investor</a>
				</article>
				<article class="plan plan-dark">
					<div class="plan-head">
						<div>
							<div class="plan-tag">ACTIVE MEMBER</div>
							<h3>Cooperator</h3>
						</div>
						<div class="plan-figure">
							<div class="figure">Profit share</div>
							<div class="figure-sub">after each AGM</div>
						</div>
					</div>
					<dl class="rows">
						{#each coopRows as [k, v] (k)}
							<div class="row"><dt>{k}</dt><dd>{v}</dd></div>
						{/each}
					</dl>
					<a href="/register?cat=Cooperator" class="btn btn-plan">Apply as Cooperator</a>
				</article>
			</div>
			<p class="fine-print">
				Membership rights and obligations are subject to the Society’s registered bye-laws and
				applicable cooperative legislation.
			</p>
		</section>

		<section id="join" class="join">
			<div class="container join-inner">
				<div class="join-head">
					<div class="join-title">
						<span class="eyebrow eyebrow-light">HOW TO JOIN</span>
						<h2>Less paperwork. Mostly online.</h2>
					</div>
					<div class="who">
						<div class="who-label">Who can join</div>
						<div class="chips">
							<span>Academics &amp; professionals with proven integrity</span>
							<span>On behalf of their children or wards</span>
						</div>
					</div>
				</div>
				<ol class="steps">
					{#each steps as [title, desc], i (title)}
						<li class="step">
							<span class="step-num" aria-hidden="true">{i + 1}</span>
							<h3>{title}</h3>
							<p>{desc}</p>
						</li>
					{/each}
				</ol>
				<div class="join-cta">
					<a href="/register" class="btn btn-white btn-lg">Fill the registration form →</a>
					<a href="/register/form" class="paper-link">Prefer paper? Download a form (PDF)</a>
				</div>
			</div>
		</section>

		<section id="president" class="container president">
			<figure class="portrait">
				<img
					src={presidentPhoto}
					alt="Portrait of Dr. Osamede Success Abusomwan, President of FinGlobe Cooperative"
					width="1200"
					height="1500"
					loading="lazy"
					decoding="async"
				/>
				<figcaption class="caption">
					<b>Dr. O. S. Abusomwan</b><br /><span>President, FinGlobe MPCSL</span>
				</figcaption>
			</figure>
			<div class="bio">
				<span class="eyebrow">MEET THE PRESIDENT</span>
				<h2>Academic Excellence. Banking Experience. Institutional Leadership. Professional Integrity.</h2>
				<p>
					FinGlobe MPCSL is led by Dr. O. S. Abusomwan, an Associate Professor of Monetary and Financial Economics at the University of Benin, whose distinguished academic background, professional banking experience and institutional leadership provide a strong foundation for the Society’s strategic direction and financial management.
				</p>
				<p>
					Dr. Abusomwan holds a Bachelor’s degree in Banking and Finance, a Master’s degree in Economics and Statistics, and a PhD in Monetary and Financial Economics.
				</p>
				<p>
					Before transitioning into academia, he served as Operations Manager at United Bank for Africa Plc (UBA), where he distinguished himself professionally, earning recognition as Best Trainee at the Bank’s Head Office, Marina, Lagos. He also served as Brand Champion and as UBA’s representative to the Standards Organisation of Nigeria.
				</p>
				<p>
					His leadership experience extends beyond banking and academia. Within the Academic Staff Union of Universities (ASUU), University of Benin Branch, he served as Treasurer and subsequently as Secretary. As Immediate Past Secretary, he brings valuable experience in financial stewardship, organisational administration, institutional governance and stakeholder engagement.
				</p>
				<p>
					Under his leadership, FinGlobe MPCSL is supported by a multidisciplinary management team comprising seasoned professionals and experts in economics, finance, investment management and real estate.
				</p>
				<p>
					The combination of academic scholarship, practical banking experience, institutional leadership and multidisciplinary professional expertise provides a strong foundation for the Society’s commitment to prudent financial management, responsible investment practices, transparency, accountability and sustainable wealth creation.
				</p>
				<p class="closing">
					At FinGlobe, sound financial decisions begin with knowledge, experience and integrity.
				</p>
				<blockquote>“Wouldn’t you rather join us?”</blockquote>
			</div>
		</section>

		<section id="contact" class="container contact-wrap">
			<div class="contact">
				<div class="contact-ring"></div>
				<div class="contact-copy">
					<h2>Talk to us. We reply within 24 hours.</h2>
					<p>Investment, real-estate and mortgage consultations are free for members.</p>
					<a href="/register" class="btn btn-contact btn-lg">Become a member →</a>
				</div>
				<div class="contact-list">
					<div>
						<span class="k">Call</span><span class="v phones"
							><a href="tel:+2348149831092">0814 983 1092</a><a href="tel:+2348071213866"
								>0807 121 3866</a
							><a href="tel:+2347066164363">0706 616 4363</a><a href="tel:+2348036330119"
								>0803 633 0119</a
							></span
						>
					</div>
					<a href="https://wa.me/2348149831092"
						><span class="k">WhatsApp</span><span class="v">0814 983 1092</span></a
					>
					<a href="mailto:info@finglobecoop.com"
						><span class="k">Email</span><span class="v">info@finglobecoop.com</span></a
					>
					<div>
						<span class="k">Head office</span><span class="v address"
							>FinGlobe Hall, Suite 19, Mammy Lane, NASST, Isiohor, Benin City, Edo State</span
						>
					</div>
					<div>
						<span class="k">Branch office</span><span class="v address"
							>74, First East Circular Road, Benin City, Edo State</span
						>
					</div>
				</div>
			</div>
		</section>
	</main>

	<footer>
		<div class="container footer-inner">
			<span>© {new Date().getFullYear()} FinGlobe Multi-Purpose Cooperative Society Ltd · Reg. No. 0094036</span>
			<span><i>{SITE.tagline}</i> · <span class="mono">finglobecoop.com</span></span>
		</div>
	</footer>
</div>

<style>
	.page {
		min-height: 100vh;
		display: flex;
		flex-direction: column;
	}
	main {
		display: flex;
		flex-direction: column;
	}
	.container {
		max-width: 1200px;
		width: 100%;
		margin: 0 auto;
		padding-left: 24px;
		padding-right: 24px;
	}
	h1,
	h2,
	h3,
	p {
		margin: 0;
	}
	h2 {
		font-size: clamp(32px, 4vw, 48px);
		line-height: 1.06;
		letter-spacing: -0.03em;
		font-weight: 700;
		text-wrap: balance;
	}

	/* Buttons */
	.btn {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		gap: 10px;
		border-radius: var(--radius-sm);
		font-weight: 600;
		transition:
			background-color 0.15s,
			color 0.15s,
			border-color 0.15s;
	}
	.btn-lg {
		padding: 16px 26px;
		font-size: 16px;
	}
	.btn-header {
		flex: none;
		background: var(--blue);
		color: #fff;
		padding: 11px 18px;
		font-size: 14.5px;
	}
	.btn-header:hover {
		background: var(--navy);
		color: #fff;
	}
	.btn-red {
		background: var(--red);
		color: #fff;
	}
	.btn-red:hover {
		background: var(--red-dark);
		color: #fff;
	}
	.btn-outline {
		background: #fff;
		color: var(--navy);
		border: 1px solid var(--line-input);
		padding: 16px 24px;
	}
	.btn-outline:hover {
		border-color: var(--blue);
		color: var(--blue);
	}
	.btn-white {
		align-self: flex-start;
		background: #fff;
		color: var(--navy);
	}
	.btn-white:hover {
		background: var(--red);
		color: #fff;
	}
	.join-cta {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 14px 24px;
	}
	.paper-link {
		color: #fff;
		font-weight: 600;
		text-decoration: underline;
		text-underline-offset: 3px;
	}
	.paper-link:hover {
		color: #ffd3d5;
	}

	/* Header */
	.site-header {
		position: sticky;
		top: 0;
		z-index: 10;
		background: rgba(247, 247, 244, 0.92);
		backdrop-filter: blur(10px);
		-webkit-backdrop-filter: blur(10px);
		border-bottom: 1px solid var(--line);
	}
	.header-inner {
		padding-top: 14px;
		padding-bottom: 14px;
		display: flex;
		align-items: center;
		gap: 24px;
	}
	.brand {
		flex: none;
	}
	nav {
		flex: 1;
		display: flex;
		gap: 26px;
		justify-content: center;
		overflow-x: auto;
		font-size: 15px;
		font-weight: 500;
		white-space: nowrap;
		scrollbar-width: none;
	}
	nav a {
		color: var(--navy);
	}
	nav a:hover {
		color: var(--red);
	}
	@media (max-width: 860px) {
		nav {
			display: none;
		}
		.header-inner {
			justify-content: space-between;
		}
	}

	.draft-bar {
		background: var(--navy);
		color: #fff;
		font-size: 14.5px;
	}
	.draft-bar-inner {
		padding-top: 10px;
		padding-bottom: 10px;
		display: flex;
		flex-wrap: wrap;
		justify-content: center;
		gap: 6px 16px;
	}
	.draft-bar a {
		color: #fff;
		font-weight: 700;
		text-decoration: underline;
		text-underline-offset: 3px;
	}
	.draft-bar a:hover {
		color: #ff8a8f;
	}

	/* Hero */
	.hero {
		position: relative;
		overflow: hidden;
		background-image:
			linear-gradient(#e9eaee 1px, transparent 1px),
			linear-gradient(90deg, #e9eaee 1px, transparent 1px);
		background-size: 56px 56px;
		background-position: -1px -1px;
	}
	.hero-fade {
		position: absolute;
		inset: 0;
		background: linear-gradient(180deg, rgba(247, 247, 244, 0.2), var(--paper) 92%);
	}
	.hero-grid {
		position: relative;
		padding-top: clamp(48px, 8vw, 104px);
		padding-bottom: clamp(48px, 6vw, 80px);
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(min(100%, 440px), 1fr));
		gap: 56px;
		align-items: center;
	}
	.hero-copy {
		display: flex;
		flex-direction: column;
		gap: 28px;
	}
	.badge {
		display: inline-flex;
		align-self: flex-start;
		align-items: center;
		gap: 10px;
		padding: 6px 12px 6px 8px;
		border: 1px solid var(--line-input);
		border-radius: var(--radius-sm);
		background: #fff;
		font: 500 12.5px var(--mono);
		color: var(--blue);
	}
	.dot {
		width: 8px;
		height: 8px;
		border-radius: 50%;
		background: var(--green);
	}
	h1 {
		font-size: clamp(36px, 5vw, 60px);
		line-height: 1.05;
		letter-spacing: -0.035em;
		font-weight: 700;
		text-wrap: balance;
	}
	.accent {
		color: var(--red);
	}
	/* The headlines share one grid cell, so the hero keeps the height of the longest one. */
	.headline {
		display: grid;
	}
	.headline .line {
		grid-area: 1 / 1;
		opacity: 0;
		visibility: hidden;
		transform: translateY(6px);
		transition:
			opacity 0.7s ease,
			transform 0.7s ease,
			visibility 0.7s;
	}
	.headline .line.on {
		opacity: 1;
		visibility: visible;
		transform: none;
	}
	.lede {
		font-size: clamp(16px, 1.4vw, 18.5px);
		line-height: 1.6;
		color: var(--text-2);
		max-width: 600px;
		text-wrap: pretty;
		display: flex;
		flex-direction: column;
		gap: 12px;
	}
	.cta-row {
		display: flex;
		flex-wrap: wrap;
		gap: 12px;
	}

	/* Calculator */
	.calc {
		background: var(--navy);
		color: #fff;
		border-radius: var(--radius-lg);
		padding: 32px;
		box-shadow: 0 30px 60px -20px rgba(14, 27, 61, 0.45);
		display: flex;
		flex-direction: column;
		gap: 26px;
		position: relative;
		overflow: hidden;
	}
	.calc > :not(.ring) {
		position: relative;
	}
	.ring {
		position: absolute;
		border-radius: 50%;
		border: 1px solid rgba(255, 255, 255, 0.08);
	}
	.ring-1 {
		width: 340px;
		height: 340px;
		right: -120px;
		top: -140px;
	}
	.ring-2 {
		width: 220px;
		height: 220px;
		right: -60px;
		top: -80px;
	}
	.calc-head {
		display: flex;
		justify-content: space-between;
		align-items: center;
		gap: 12px;
	}
	.calc-title {
		font: 500 12px var(--mono);
		letter-spacing: 0.14em;
		color: #aeb9d6;
	}
	.pill {
		font: 500 12px var(--mono);
		background: var(--red);
		padding: 5px 10px;
		border-radius: var(--radius-sm);
		white-space: nowrap;
	}
	.calc-amount {
		display: flex;
		flex-direction: column;
		gap: 12px;
	}
	.calc-amount label,
	.calc-tenure > span {
		font-size: 14px;
		color: #aeb9d6;
	}
	.amount {
		font-size: clamp(34px, 4vw, 46px);
		font-weight: 700;
		letter-spacing: -0.03em;
		font-variant-numeric: tabular-nums;
	}
	.calc input[type='range'] {
		width: 100%;
	}
	.range-ends {
		display: flex;
		justify-content: space-between;
		font: 400 12px var(--mono);
		color: #7f8bad;
	}
	.calc-tenure {
		display: flex;
		flex-direction: column;
		gap: 10px;
	}
	.tenures {
		display: grid;
		grid-template-columns: repeat(3, 1fr);
		gap: 8px;
	}
	.tenures button {
		font: 600 15px var(--sans);
		padding: 12px 0;
		border-radius: var(--radius-sm);
		cursor: pointer;
		border: 1px solid rgba(255, 255, 255, 0.2);
		background: transparent;
		color: #fff;
	}
	.tenures button.active {
		background: #fff;
		color: var(--navy);
		border-color: #fff;
	}
	.calc-results {
		display: grid;
		grid-template-columns: 1fr 1fr;
		gap: 1px;
		background: rgba(255, 255, 255, 0.12);
		border-radius: var(--radius-md);
		overflow: hidden;
	}
	.calc-results > div {
		background: var(--navy-2);
		padding: 18px;
		min-width: 0;
	}
	.result-label {
		font-size: 13px;
		color: #aeb9d6;
	}
	.result-value {
		font-size: 24px;
		font-weight: 700;
		margin-top: 6px;
		font-variant-numeric: tabular-nums;
		overflow-wrap: anywhere;
	}
	.result-value.green {
		color: #7fe0b0;
	}
	.calc-note {
		font-size: 12.5px;
		line-height: 1.5;
		color: #8c97b8;
	}

	/* Stats */
	.stats-wrap {
		position: relative;
		padding-bottom: 64px;
	}
	.stats {
		margin: 0;
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
		border: 1px solid var(--line);
		border-radius: var(--radius-md);
		background: #fff;
		overflow: hidden;
	}
	.stat {
		padding: 24px 26px;
		display: flex;
		flex-direction: column-reverse;
		box-shadow: 1px 0 0 var(--line-soft);
	}
	.stat dd {
		margin: 0;
		font-size: 32px;
		font-weight: 700;
		letter-spacing: -0.03em;
		color: var(--blue);
	}
	.stat dt {
		font-size: 14.5px;
		color: var(--muted);
		margin-top: 4px;
	}

	/* Why */
	.why {
		background: #fff;
		border-top: 1px solid var(--line);
		border-bottom: 1px solid var(--line);
	}
	.why-grid {
		padding-top: clamp(64px, 8vw, 112px);
		padding-bottom: clamp(64px, 8vw, 112px);
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(min(100%, 320px), 1fr));
		gap: 56px;
	}
	.why-intro {
		display: flex;
		flex-direction: column;
		gap: 18px;
		align-self: start;
	}
	/* Pin the intro beside the cards only when they sit side by side (two columns);
	   in the single-column phone layout it would slide over the cards. */
	@media (min-width: 760px) {
		.why-intro {
			position: sticky;
			top: 100px;
		}
	}
	.why-intro p,
	.section-head p {
		font-size: 17px;
		line-height: 1.6;
		color: var(--text-2);
		text-wrap: pretty;
	}
	.benefits {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(min(100%, 250px), 1fr));
		gap: 1px;
		background: var(--line);
		border: 1px solid var(--line);
		border-radius: var(--radius-md);
		overflow: hidden;
	}
	.benefit {
		background: #fff;
		padding: 28px;
		display: flex;
		flex-direction: column;
		gap: 10px;
	}
	.num {
		font: 500 12px var(--mono);
		color: var(--red);
	}
	.benefit h3 {
		font-size: 19px;
		font-weight: 700;
		letter-spacing: -0.01em;
	}
	.benefit p {
		font-size: 15px;
		line-height: 1.55;
		color: var(--muted);
		text-wrap: pretty;
	}

	/* Membership */
	.membership {
		padding-top: clamp(64px, 8vw, 112px);
		padding-bottom: clamp(64px, 8vw, 112px);
		display: flex;
		flex-direction: column;
		gap: 40px;
	}
	.section-head {
		display: flex;
		flex-direction: column;
		gap: 16px;
		max-width: 620px;
	}
	.plans {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(min(100%, 340px), 1fr));
		gap: 20px;
	}
	.plan {
		background: #fff;
		border: 1px solid var(--line);
		border-radius: var(--radius-lg);
		padding: 32px;
		display: flex;
		flex-direction: column;
		gap: 24px;
		--row-line: var(--line-soft);
		--row-key: var(--muted);
	}
	.plan-dark {
		background: var(--blue);
		border-color: var(--blue);
		color: #fff;
		--row-line: rgba(255, 255, 255, 0.14);
		--row-key: #b9c6ea;
	}
	.plan-head {
		display: flex;
		justify-content: space-between;
		align-items: start;
		gap: 12px;
	}
	.plan-tag {
		font: 500 12px var(--mono);
		color: var(--row-key);
		letter-spacing: 0.1em;
	}
	.plan h3 {
		margin-top: 8px;
		font-size: 30px;
		letter-spacing: -0.02em;
	}
	.plan-figure {
		text-align: right;
	}
	.figure {
		font-size: 30px;
		font-weight: 700;
		letter-spacing: -0.02em;
		color: var(--blue);
	}
	.plan-dark .figure {
		color: #fff;
	}
	.figure-sub {
		font-size: 13px;
		color: var(--row-key);
	}
	.rows {
		margin: 0;
		display: flex;
		flex-direction: column;
	}
	.row {
		display: flex;
		justify-content: space-between;
		gap: 16px;
		padding: 13px 0;
		border-top: 1px solid var(--row-line);
		font-size: 15px;
	}
	.row dt {
		color: var(--row-key);
	}
	.row dd {
		margin: 0;
		font-weight: 600;
		text-align: right;
	}
	.btn-plan {
		margin-top: auto;
		padding: 14px;
		border: 1.5px solid var(--blue);
		color: var(--blue);
	}
	.btn-plan:hover {
		background: var(--blue);
		color: #fff;
	}
	.plan-dark .btn-plan {
		background: #fff;
		border-color: #fff;
		color: var(--blue);
	}
	.plan-dark .btn-plan:hover {
		background: var(--red);
		border-color: var(--red);
		color: #fff;
	}
	.fine-print {
		font-size: 13.5px;
		color: var(--muted);
		line-height: 1.55;
	}

	/* How to join */
	.join {
		background: var(--navy);
		color: #fff;
	}
	.join-inner {
		padding-top: clamp(64px, 8vw, 112px);
		padding-bottom: clamp(64px, 8vw, 112px);
		display: flex;
		flex-direction: column;
		gap: 48px;
	}
	.join-head {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(min(100%, 360px), 1fr));
		gap: 40px;
		align-items: end;
	}
	.join-title {
		display: flex;
		flex-direction: column;
		gap: 16px;
	}
	.eyebrow-light {
		color: #ff8a8f;
	}
	.who {
		display: flex;
		flex-direction: column;
		gap: 10px;
	}
	.who-label {
		font-size: 14px;
		color: #aeb9d6;
	}
	.chips {
		display: flex;
		flex-wrap: wrap;
		gap: 8px;
	}
	.chips span {
		border: 1px solid rgba(255, 255, 255, 0.22);
		padding: 9px 14px;
		border-radius: var(--radius-sm);
		font-size: 15px;
	}
	.steps {
		list-style: none;
		margin: 0;
		padding: 0;
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(min(100%, 240px), 1fr));
		gap: 16px;
	}
	.step {
		background: var(--navy-2);
		border-radius: var(--radius-md);
		padding: 28px;
		display: flex;
		flex-direction: column;
		gap: 14px;
		min-height: 200px;
	}
	.step-num {
		width: 40px;
		height: 40px;
		border-radius: 50%;
		background: var(--red);
		display: flex;
		align-items: center;
		justify-content: center;
		font-weight: 700;
	}
	.step h3 {
		margin-top: 8px;
		font-size: 20px;
		font-weight: 700;
	}
	.step p {
		font-size: 15px;
		line-height: 1.55;
		color: #aeb9d6;
	}

	/* President */
	.president {
		padding-top: clamp(64px, 8vw, 112px);
		padding-bottom: clamp(64px, 8vw, 112px);
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(min(100%, 380px), 1fr));
		gap: 56px;
		align-items: center;
	}
	.portrait {
		aspect-ratio: 4 / 5;
		max-width: 460px;
		width: 100%;
		border-radius: var(--radius-lg);
		background: #14171f;
		display: flex;
		align-items: flex-end;
		padding: 12px;
		margin: 0;
		overflow: hidden;
		position: relative;
	}
	.portrait img {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
		object-fit: cover;
		object-position: center 30%;
	}
	/* A small label tucked into the bottom corner so it never covers the face. */
	.caption {
		position: relative;
		background: rgba(255, 255, 255, 0.92);
		border-radius: var(--radius-sm);
		padding: 6px 10px;
		font-size: 11.5px;
		line-height: 1.35;
		box-shadow: 0 6px 18px -8px rgba(14, 27, 61, 0.3);
	}
	.caption span {
		color: var(--text-2);
	}
	.caption span {
		color: var(--muted);
	}
	.bio {
		display: flex;
		flex-direction: column;
		gap: 18px;
	}
	.bio .closing {
		font-weight: 600;
		color: var(--navy);
	}
	/* The biography is long: keep the portrait in view beside it on wide screens. */
	@media (min-width: 960px) {
		.president {
			align-items: start;
		}
		.portrait {
			position: sticky;
			top: 96px;
		}
	}
	.bio h2 {
		font-size: clamp(30px, 3.6vw, 44px);
		line-height: 1.1;
	}
	.bio p {
		font-size: 17px;
		line-height: 1.65;
		color: var(--text-2);
		text-wrap: pretty;
	}
	blockquote {
		margin: 6px 0 0;
		padding: 0 0 0 20px;
		border-left: 3px solid var(--red);
		font-size: 22px;
		font-weight: 600;
		letter-spacing: -0.01em;
		color: var(--blue);
	}

	/* Contact */
	.contact-wrap {
		padding-top: clamp(64px, 8vw, 112px);
		padding-bottom: clamp(64px, 8vw, 112px);
	}
	.contact {
		background: var(--red);
		color: #fff;
		border-radius: var(--radius-lg);
		padding: clamp(32px, 5vw, 64px);
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(min(100%, 320px), 1fr));
		gap: 40px;
		position: relative;
		overflow: hidden;
	}
	.contact-ring {
		position: absolute;
		width: 420px;
		height: 420px;
		border-radius: 50%;
		border: 1px solid rgba(255, 255, 255, 0.18);
		right: -140px;
		bottom: -200px;
	}
	.contact-copy {
		display: flex;
		flex-direction: column;
		gap: 18px;
		position: relative;
	}
	.contact-copy h2 {
		font-size: clamp(32px, 4vw, 52px);
		line-height: 1.04;
	}
	.contact-copy p {
		font-size: 17px;
		line-height: 1.6;
		color: #ffe4e5;
	}
	.btn-contact {
		align-self: flex-start;
		background: #fff;
		color: var(--red);
		font-weight: 700;
		margin-top: 8px;
	}
	.btn-contact:hover {
		background: var(--navy);
		color: #fff;
	}
	.contact-list {
		display: grid;
		grid-template-columns: 1fr;
		gap: 1px;
		background: rgba(255, 255, 255, 0.22);
		border-radius: var(--radius-md);
		overflow: hidden;
		position: relative;
		align-self: start;
	}
	.contact-list > * {
		background: #b5252c;
		padding: 18px 20px;
		color: #fff;
		display: flex;
		justify-content: space-between;
		gap: 16px;
	}
	.contact-list a:hover {
		background: #a2212a;
		color: #fff;
	}
	.k {
		color: #ffd3d5;
		flex: none;
	}
	.v {
		font-weight: 600;
		text-align: right;
		overflow-wrap: anywhere;
	}
	.address {
		line-height: 1.45;
	}
	.phones {
		display: flex;
		flex-direction: column;
		align-items: flex-end;
		gap: 4px;
	}
	.phones a {
		color: #fff;
	}
	.phones a:hover {
		text-decoration: underline;
	}

	/* Footer */
	footer {
		border-top: 1px solid var(--line);
		margin-top: auto;
	}
	.footer-inner {
		padding-top: 32px;
		padding-bottom: 32px;
		display: flex;
		flex-wrap: wrap;
		justify-content: space-between;
		gap: 16px;
		font-size: 13.5px;
		color: var(--muted);
	}
	.mono {
		font-family: var(--mono);
	}
</style>
