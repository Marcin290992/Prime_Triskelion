// One place for every service. The homepage panel (ServicesSection), /services and the service pages (/services/[slug])
// read from here. A service WITH `page` gets /services/<id>/ ; the others still point to their card on /services.
//
// All numbers, prices-in-text and the questions below are DRAFT COPY: confirm before launch.

export interface ServiceItem { title: string; text: string; receives: string; }
export interface ServiceStep { title: string; text: string; }
export interface ServiceFaq { q: string; a: string; }

export interface ServicePage {
	/** The H1, with the one lower-case red word marked *like this*. */
	headline: string;
	intro: string;
	facts: Array<{ label: string; value: string }>;
	included: ServiceItem[];
	steps: ServiceStep[];
	forWho: string[];
	notFor: string[];
	priceHint: string;
	faqs: ServiceFaq[];
	/** Titles of the projects (SelectedWorkSection) shown as related work. */
	work: string[];
}

export interface Service {
	id: string;
	name: string;
	/** The one sentence (homepage panel). */
	line: string;
	/** What it gives the client. */
	result: string;
	items: string[];
	page?: ServicePage;
}

export const services: Service[] = [
	{
		id: 'websites', name: 'Websites',
		line: 'Written, designed and built to bring enquiries.',
		result: 'More of your visitors become enquiries.',
		items: ['Landing pages', 'Custom multi-page sites', 'Content you can edit yourself', 'SEO & performance built in', 'Connected to the tools you use'],
		page: {
			headline: 'Turn quiet visitors into *enquiries.*',
			intro: 'I write, design and build your website myself, from the first conversation to the day it goes live, so every part of it is made to make someone pick up the phone.',
			facts: [
				{ label: 'From', value: '£4,500' },
				{ label: 'Timeline', value: '3–8 weeks' },
				{ label: 'Who builds it', value: 'One person, start to finish' },
			],
			included: [
				{ title: 'Landing pages', text: 'One page, one offer, one clear next step. Built for the traffic you already pay for or earn.', receives: 'A page that converts, tracked from first click' },
				{ title: 'Custom multi-page sites', text: 'A full site designed around how your clients decide: what they doubt, what they ask first, what makes them call.', receives: 'Site map, written copy, bespoke design and build' },
				{ title: 'Content you can edit yourself', text: 'Change a price, add a page or swap a photo without calling anyone. I show you how in a short handover.', receives: 'An editable site and a recorded walkthrough' },
				{ title: 'SEO & performance built in', text: 'Fast pages, clean structure and the right headings from day one, so the site is ready to be found, not patched later.', receives: 'Technical SEO checks and speed results before launch' },
				{ title: 'Works on every screen', text: 'Designed on a phone first and checked on real laptops, tablets and large monitors, not only in a preview.', receives: 'A tested layout from 360 px to a 4K display' },
				{ title: 'Connected to your tools', text: 'Forms that reach your inbox or CRM, bookings that land in your calendar, tracking that shows where enquiries come from.', receives: 'Forms, calendar and analytics set up and tested' },
			],
			steps: [
				{ title: 'Strategy & copy', text: 'We talk about your clients first. Then I write the words.' },
				{ title: 'Design', text: 'A bespoke design for your brand, shown to you before any code.' },
				{ title: 'Build', text: 'Fast, accessible and editable, with the motion kept in service of the message.' },
				{ title: 'Launch & measure', text: 'Checks, go-live, and tracking so you see what the site brings in.' },
			],
			forWho: [
				'A business that wins clients online and knows its site could do more.',
				'Owners who want one person accountable for the words, the design and the code.',
				'Projects where the site has to look as good as the work behind it.',
			],
			notFor: [
				'A template site in a weekend.',
				'Projects that need a team of ten and a six-month committee.',
				'Sites chosen on price alone.',
			],
			priceHint: 'Websites start at £4,500 (Launch), £12,000 (Signature) or £1,800 a month (Partner).',
			faqs: [
				{ q: 'How long does a website take?', a: 'A single landing page takes 3–4 weeks. A complete site takes 6–8 weeks. The timeline is fixed in writing before we start.' },
				{ q: 'What do you need from me?', a: 'A conversation about your business and your clients, access to what you already have (logo, photos, old site), and quick feedback at three checkpoints.' },
				{ q: 'Can I edit the site myself?', a: 'Yes. You can change text, prices, images and pages without code, and I record a short walkthrough so you are never stuck.' },
				{ q: 'Is SEO included?', a: 'The technical side is: structure, speed, headings, meta and tracking. Ongoing SEO work (research, new pages, reports) is its own service.' },
				{ q: 'Who owns the website?', a: 'You do. The files, the domain and the content are yours when the project is paid for.' },
			],
			work: ['Winds of Sinai', 'UnfallFix24', 'Mousa Export'],
		},
	},
	{
		id: 'seo', name: 'SEO',
		line: 'Found by the people already searching for you.',
		result: 'More of the right people find you, without paying per click.',
		items: ['Technical SEO audit & fixes', 'Search-intent & keyword research', 'Speed & Core Web Vitals', 'Local SEO & Google Business Profile', 'Monthly ranking & enquiry reports'],
	},
	{
		id: 'automation', name: 'Automation',
		line: 'Enquiries answered and followed up, without you.',
		result: 'Fewer missed enquiries and hours of admin saved every week.',
		items: ['Forms that route and reply instantly', 'Online booking & calendar sync', 'Automated follow-ups & reminders', 'CRM & email-tool integration', 'Lead tracking, first click to client'],
	},
	{
		id: 'identity', name: 'Identity',
		line: 'A look that tells people you are worth the call.',
		result: 'A look that makes people trust you before they call.',
		items: ['Naming & positioning', 'Logo & visual identity', 'Brand guidelines', 'Typography system', 'Print & digital collateral'],
	},
	{
		id: 'motion', name: 'Motion',
		line: 'Movement that guides the eye, never distracts it.',
		result: 'A site that feels premium and holds attention.',
		items: ['Web animations & microinteractions', 'Scroll-based storytelling', 'Page transitions', 'Video editing & compositing', 'Interactive 3D elements'],
	},
	{
		id: 'direction', name: 'Direction',
		line: 'Clear thinking on what to say, and to whom.',
		result: 'A clear message, so visitors know why to choose you.',
		items: ['Strategy workshops', 'Competitor & market analysis', 'Content & UX strategy', 'Creative brief development', 'Launch & growth planning'],
	},
];

export const withPages = services.filter((s) => s.page);
export const hrefOfService = (s: Service) => (s.page ? `/services/${s.id}/` : `/services#${s.id}`);
