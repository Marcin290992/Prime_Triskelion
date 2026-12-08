// One picture per service (the homepage panel, /services and the service pages use the same ones).
import type { ImageMetadata } from 'astro';
import websites from '../img/unsplash/websites.jpg';
import seo from '../img/unsplash/seo.jpg';
import automation from '../img/unsplash/automation.jpg';
import identity from '../img/unsplash/identity.jpg';
import motion from '../img/unsplash/motion.jpg';
import direction from '../img/unsplash/direction.jpg';

export const serviceImages: Record<string, ImageMetadata> = { websites, seo, automation, identity, motion, direction };
