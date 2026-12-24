/** Photos of the shop page: a strip that snaps to one photo at a time, and a small picture for each. */
export function initGallery(root: HTMLElement): void {
  const stage = root.querySelector<HTMLElement>('[data-gallery-stage]')!;
  const thumbs = Array.from(root.querySelectorAll<HTMLButtonElement>('[data-gallery-thumb]'));
  let current = 0;

  const mark = (i: number): void => {
    current = i;
    thumbs.forEach((b, n) => b.setAttribute('aria-current', String(n === i)));
  };
  const show = (i: number, behavior: ScrollBehavior): void => stage.scrollTo({ left: i * stage.clientWidth, behavior });

  thumbs.forEach((b, i) =>
    b.addEventListener('click', () => {
      // next door: slide; further away: go straight there instead of rushing past the others
      const calm = Math.abs(i - current) > 1 || window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      show(i, calm ? 'instant' : 'smooth');
      mark(i);
    }),
  );
  stage.addEventListener('scroll', () => {
    const at = stage.scrollLeft / stage.clientWidth;
    if (Math.abs(at - Math.round(at)) < 0.1) mark(Math.round(at));
  }, { passive: true });
  new ResizeObserver(() => show(current, 'instant')).observe(stage);
}
