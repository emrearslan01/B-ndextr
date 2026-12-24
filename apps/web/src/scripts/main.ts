// BINDEX — home page entry point
import { popFeatures, rotateHeadlines } from './headline';
import { initOpening } from './opening';
import { initShowroom } from './showroom';

initShowroom(document.querySelector<HTMLElement>('#experience'), initOpening(document.querySelector<HTMLElement>('.hm-comb')));
rotateHeadlines(document.querySelector<HTMLElement>('[data-headlines]'));
popFeatures(document.querySelector<HTMLElement>('[data-features]'));
