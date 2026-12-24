/**
 * Animations run only where the visitor can see them. Every section of the page is watched;
 * one that is out of sight gets .is-away, and style.css pauses all animations in it.
 * They go on where they stopped. Works for any CSS animation added to a section later.
 * (Loops in scripts stop by themselves: the 3D view and the zippers draw only while they move.)
 */
export function initMotionGate(): void {
  const header = document.querySelector<HTMLElement>('.bx-nav')?.offsetHeight ?? 0; // what lies under the header counts as out of sight
  const gate = new IntersectionObserver(
    (entries) => entries.forEach((e) => e.target.classList.toggle('is-away', !e.isIntersecting)),
    { rootMargin: `${-header - 1}px 0px 0px` },
  );
  document.querySelectorAll('main section, .bx-footer').forEach((s) => gate.observe(s));
}
