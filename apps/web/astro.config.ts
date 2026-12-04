import { defineConfig } from 'astro/config';
import securityHeaders from './integrations/security-headers';

// Static build served by the Worker through Workers Static Assets (see /wrangler.toml).
export default defineConfig({
  site: 'https://bindextr.com',
  output: 'static',
  trailingSlash: 'never',
  build: {
    // /odeme → odeme.html, served by Workers assets at /odeme (no trailing-slash redirect)
    format: 'file',
    inlineStylesheets: 'never',
  },
  vite: {
    build: {
      // Keep scripts as separate files: fewer inline hashes in the CSP.
      assetsInlineLimit: 0,
    },
  },
  integrations: [securityHeaders()],
  devToolbar: { enabled: false },
});
