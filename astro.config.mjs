import { defineConfig } from 'astro/config';
import { loadEnv } from 'vite';

// Javni URL (canonical, Open Graph). Zadano https://plkbolest.hr; može se nadjačati sa SITE_URL u .env.
const { SITE_URL } = loadEnv(process.env.NODE_ENV ?? 'production', process.cwd(), '');

export default defineConfig({
  site: SITE_URL || 'https://plkbolest.hr',
  trailingSlash: 'ignore',
  build: { format: 'directory', inlineStylesheets: 'auto' },
  compressHTML: true,
  image: { responsiveStyles: false },
});
