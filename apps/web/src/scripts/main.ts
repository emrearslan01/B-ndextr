// BINDEX — home page entry point
import { popFeatures, rotateHeadlines } from './headline';
import { initShowroom } from './showroom';
import { initProductOffer } from './shop/offer';

const section = document.querySelector<HTMLElement>('#experience');
initShowroom(section);
initProductOffer(section);
rotateHeadlines(document.querySelector<HTMLElement>('[data-headlines]'));
popFeatures(document.querySelector<HTMLElement>('[data-features]'));
