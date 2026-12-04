// Runs on every page: cart badge + drawer, offline cache for static assets.
import { initCart } from './drawer';

initCart();

if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(() => {
      /* offline cache is optional */
    });
  });
}
