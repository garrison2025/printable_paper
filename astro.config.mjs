import { defineConfig } from 'astro/config';

const siteUrl = (process.env.SITE_URL || 'https://printablepaperpdf.com').replace(/\/+$/, '');
const contactEmail = (process.env.PUBLIC_CONTACT_EMAIL || 'contact@printablepaperpdf.com').trim();

if (process.env.SITE_INDEXABLE !== 'false') {
  const url = new URL(siteUrl);
  if (url.protocol !== 'https:' || siteUrl !== url.origin || /(^|\.)(example\.com|pages\.dev|localhost)$/.test(url.hostname))
    throw new Error('Set SITE_URL to the verified HTTPS production origin before indexing.');
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(contactEmail))
    throw new Error('Set PUBLIC_CONTACT_EMAIL for the production Contact page.');
}

export default defineConfig({
  site: siteUrl,
  output: 'static',
  trailingSlash: 'always',
  build: {
    format: 'directory',
    inlineStylesheets: 'auto',
  },
  vite: {
    build: {
      sourcemap: false,
    },
  },
});
