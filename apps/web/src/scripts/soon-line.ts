/** The timeline draws itself when it comes into view. */
export function drawSoonLine(line: HTMLElement | null): void {
  if (!line || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  line.classList.add('is-waiting');
  new IntersectionObserver((entries, io) => {
    if (!entries.some((e) => e.isIntersecting)) return;
    io.disconnect();
    line.classList.replace('is-waiting', 'is-drawing');
  }, { threshold: 0.6 }).observe(line);
}
