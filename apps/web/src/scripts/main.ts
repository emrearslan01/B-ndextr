// BINDEX — home page entry point
import { popFeatures, rotateHeadlines } from './headline';
import { initShowroom } from './showroom';

initShowroom(document.querySelector<HTMLElement>('#experience'));
rotateHeadlines(document.querySelector<HTMLElement>('[data-headlines]'));
popFeatures(document.querySelector<HTMLElement>('[data-features]'));
