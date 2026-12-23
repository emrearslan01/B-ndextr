// BINDEX — home page entry point
import { initShowroom } from './showroom';
import { initProductOffer } from './shop/offer';

const section = document.querySelector<HTMLElement>('#experience');
initShowroom(section);
initProductOffer(section);
