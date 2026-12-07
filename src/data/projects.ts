// One place for every project. The list page (/projects) and the case-study
// template (/projects/[slug]) both read from here.
//
// A project WITHOUT `detail` is a placeholder: it shows on the list but has no
// page yet (its card links nowhere). Add `detail` and it gets /projects/<slug>/.
import type { ImageMetadata } from 'astro';
import desert from '../img/unsplash/desert.jpg';
import placeholderTwo from '../img/services/websites.jpg';
import placeholderThree from '../img/process/development.jpg';
import scr1 from '../img/wos/screen-1.jpg';
import scr2 from '../img/wos/screen-2.jpg';
import scr3 from '../img/wos/screen-3.jpg';
import scr4 from '../img/wos/screen-4.jpg';

export interface GalleryImage {
  img: ImageMetadata;
  /** width / height, e.g. '16 / 10' */
  ratio: string;
  alt?: string;
}

export interface ProjectTab {
  label: string;
  text?: string;
  list?: string[];
}

export interface ProjectDetail {
  /** Short line in the case-study meta, e.g. "Branding & Web" */
  short: string;
  summary: string;
  /** Live site (the "Live" pill and the hero button). */
  url?: string;
  /** Picture of the desktop cinematic hero. */
  heroImage: ImageMetadata;
  /** The two big words that part on the desktop hero. */
  heroWords: [string, string];
  /** Title broken over two lines. */
  titleLines: [string, string];
  tabs: ProjectTab[];
  /** Rows of the gallery: one picture = full width, two = a pair. */
  gallery: GalleryImage[][];
}

export interface Project {
  slug: string;
  title: string;
  categories: string[];
  year: string;
  /** Card picture on the list: a local image, or a URL for a placeholder. */
  card: ImageMetadata;
  /** Where the picture's subject sits across it, 0 (left) .. 1 (right): a narrow screen crops the picture around it. */
  focus?: number;
  detail?: ProjectDetail;
}

export const projects: Project[] = [
  {
    slug: 'winds-of-sinai',
    title: 'Winds of Sinai',
    categories: ['Brand Identity', 'Web Design', 'Development'],
    year: '2025',
    card: desert,
    focus: 0.15,
    detail: {
      short: 'Branding & Web',
      summary:
        'Full brand identity and website for a premium desert travel & experiences brand rooted in the Sinai Peninsula.',
      url: 'https://windsofsinai.com',
      heroImage: desert,
      heroWords: ['WINDS OF', 'SINAI'],
      titleLines: ['Winds', 'Of Sinai'],
      tabs: [
        {
          label: 'Challenge',
          text: "A travel brand with deep roots in Sinai's landscape and culture needed an identity that could compete globally — premium, evocative, and trusted — without losing its authentic desert soul.",
        },
        {
          label: 'Approach',
          text: 'I started with a brand sprint — mood boards, competitor mapping, and tone-of-voice workshops. The visual language was built around sand, silence, and scale: muted earth palettes, wide-body type, and considered negative space.',
        },
        {
          label: 'Delivered',
          list: [
            'Logo System & Brand Identity',
            'Color Palette & Typography',
            'Web Design (Figma)',
            'Frontend Development (Astro)',
            'SEO & Performance',
          ],
        },
      ],
      // Stand-in screens until the real screenshots arrive.
      gallery: [
        [{ img: scr1, ratio: '16 / 10', alt: 'Winds Of Sinai — homepage' }],
        [
          { img: scr2, ratio: '4 / 5', alt: 'Winds Of Sinai — about page' },
          { img: scr3, ratio: '4 / 5', alt: 'Winds Of Sinai — contact page' },
        ],
        [{ img: scr4, ratio: '16 / 10', alt: 'Winds Of Sinai — experiences page' }],
        [
          { img: scr3, ratio: '1 / 1' },
          { img: scr1, ratio: '1 / 1' },
        ],
        [{ img: scr2, ratio: '16 / 10' }],
      ],
    },
  },
  {
    slug: 'project-two',
    title: 'Project Two',
    categories: ['Web Design', 'Development'],
    year: '2024',
    card: placeholderTwo,
  },
  {
    slug: 'project-three',
    title: 'Project Three',
    categories: ['Brand Identity', 'Strategy'],
    year: '2023',
    card: placeholderThree,
  },
];

/** Projects that have a page, in list order. */
export const withPages = projects.filter((p) => p.detail);

export const hrefOf = (p: Project) => (p.detail ? `/projects/${p.slug}/` : '#');

/** The next project that has a page (wraps round); undefined when it is the only one. */
export function nextOf(slug: string): Project | undefined {
  const i = withPages.findIndex((p) => p.slug === slug);
  const next = withPages[(i + 1) % withPages.length];
  return next && next.slug !== slug ? next : undefined;
}
