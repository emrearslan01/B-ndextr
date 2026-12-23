/**
 * Shows the headlines above the feature list one after another. The thin line below
 * them fills up in three seconds (home.css); each time it is full, the next one comes.
 * The line stops under the mouse and does not run with reduced motion, and so do the headlines.
 */
export function rotateHeadlines(box: HTMLElement | null): void {
  const lines = box ? Array.from(box.querySelectorAll('p')) : [];
  if (!box || lines.length < 2) return;
  let at = 0;
  box.addEventListener('animationiteration', () => {
    lines.forEach((l) => l.classList.remove('is-gone'));
    lines[at]!.classList.replace('is-on', 'is-gone');
    at = (at + 1) % lines.length;
    lines[at]!.classList.add('is-on');
  });
}

/** The feature bubbles pop up one by one when the list comes into view. */
export function popFeatures(list: HTMLElement | null): void {
  if (!list || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  list.classList.add('is-waiting');
  new IntersectionObserver((entries, io) => {
    if (!entries.some((e) => e.isIntersecting)) return;
    io.disconnect();
    list.classList.replace('is-waiting', 'is-popping');
  }, { threshold: 0.2 }).observe(list);
}
