/**
 * Facts about the cooperative used for SEO tags, structured data and the sitemap.
 * Keep these identical to what appears on the page and on the Google Business Profile
 * (consistent name/address/phone helps local search ranking).
 */
export const SITE = {
	/** Canonical origin. Search engines are told this is the main address of every page. */
	url: 'https://finglobecoop.com',
	name: 'FinGlobe Cooperative',
	slogan: 'Cooperating for Financial Security, Investment and Wealth Creation',
	/** Used interchangeably with the slogan (the owner's wish): the hero rotates through slogan, tagline and motto. */
	tagline: 'Steady wealth for people who value integrity',
	/** The motto. Its main home is the application forms; it is also the hero's third line. */
	motto: 'Where wealth creation and financial security meet with integrity',
	legalName: 'FinGlobe Multi-Purpose Cooperative Society Ltd',
	registrationNumber: '0094036',
	foundingYear: '2013',
	email: 'info@finglobecoop.com',
	phones: ['+2348149831092', '+2348071213866', '+2347066164363', '+2348036330119'],
	whatsapp: '+2348149831092',
	address: {
		streetAddress: 'FinGlobe Hall, Suite 19, Mammy Lane, NASST, Isiohor',
		addressLocality: 'Benin City',
		addressRegion: 'Edo State',
		addressCountry: 'NG'
	},
	/** `address` above is the head office. */
	branchOffice: {
		streetAddress: '74, First East Circular Road',
		addressLocality: 'Benin City',
		addressRegion: 'Edo State',
		addressCountry: 'NG'
	},
	/** One-time fee for Cooperators, in naira. Investors pay none. */
	registrationFee: 10_000,
	president: {
		name: 'Dr. Osamede Success Abusomwan',
		jobTitle: 'President',
		description:
			'Associate Professor of Monetary and Financial Economics at the University of Benin and former Operations Manager at United Bank for Africa Plc (UBA).'
	},
	ogImage: '/og-image.png',
	locale: 'en_NG'
} as const;

export const absoluteUrl = (path: string) => new URL(path, SITE.url).href;
