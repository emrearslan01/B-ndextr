/** The pull on the zipper of the header: drag it anywhere along the zipper, the tag swings behind the hand and it slides home when let go; a click leads to the top of the home page. */
export function initZipPull(): void {
  const pull = document.querySelector<HTMLAnchorElement>('.nv-pull');
  const tag = pull?.querySelector<SVGGElement>('.nv-pull__tag');
  const nav = pull?.closest<HTMLElement>('.bx-nav');
  if (!pull || !tag || !nav) return;
  const still = matchMedia('(prefers-reduced-motion: reduce)');

  let x = 0; // distance from its place under the shop link
  let grab: number | null = null; // pointer position minus x while dragging
  let dragged = false; // the click after a drag is not a click
  let angle = 0; // degrees
  let spin = 0; // degrees per second
  let last = 0;
  let frame = 0;

  const place = (to: number): void => {
    const home = parseFloat(getComputedStyle(pull).left); // offsetLeft is rounded
    x = Math.min(Math.max(to, -home), nav.clientWidth - pull.offsetWidth - home);
    pull.style.setProperty('--x', `${x}px`);
  };
  const swing = (now: number): void => {
    const dt = Math.min((now - last) / 1000, 0.032);
    last = now;
    spin += (-110 * angle - 3.4 * spin) * dt;
    angle = Math.min(Math.max(angle + spin * dt, -70), 70);
    const rest = Math.abs(angle) < 0.2 && Math.abs(spin) < 2;
    if (rest) angle = spin = 0;
    tag.style.transform = `rotate(${angle.toFixed(2)}deg)`;
    frame = rest ? 0 : requestAnimationFrame(swing);
  };
  const push = (speed: number): void => {
    if (still.matches) return;
    pull.classList.add('is-free'); // from here on the swing is ours, not the one of the opening
    spin = Math.min(Math.max(spin + speed, -520), 520);
    if (!frame) {
      last = performance.now();
      frame = requestAnimationFrame(swing);
    }
  };

  pull.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    dragged = false;
    grab = e.clientX - x;
    pull.setPointerCapture(e.pointerId);
    pull.classList.add('is-held');
  });
  pull.addEventListener('pointermove', (e) => {
    if (grab === null) return;
    if (!dragged && Math.abs(e.clientX - grab - x) < 5) return;
    dragged = true;
    const before = x;
    place(e.clientX - grab);
    if (x !== before) push((x - before) * 14);
  });
  /** Back to its place under the shop link, on a spring without overshoot. */
  const goHome = (): void => {
    if (still.matches) return place(0);
    let speed = 0;
    let before = performance.now();
    const step = (now: number): void => {
      if (grab !== null) return; // caught again on the way
      const dt = Math.min((now - before) / 1000, 0.032);
      before = now;
      speed += (-70 * x - 16.8 * speed) * dt;
      const from = x;
      const done = Math.abs(x) < 0.5 && Math.abs(speed) < 10;
      place(done ? 0 : x + speed * dt);
      push((x - from) * 6);
      if (!done) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  };
  const drop = (): void => {
    if (grab === null) return;
    grab = null;
    if (x !== 0) goHome();
    pull.classList.remove('is-held');
  };
  pull.addEventListener('pointerup', drop);
  pull.addEventListener('pointercancel', drop);
  pull.addEventListener('pointerenter', (e) => {
    if (e.pointerType === 'mouse' && grab === null) push(180);
  });
  pull.addEventListener('click', (e) => {
    if (dragged && e.detail > 0) return e.preventDefault(); // detail 0: keyboard
    if (e.ctrlKey || e.metaKey || e.shiftKey || pull.pathname !== location.pathname) return; // the link does it
    e.preventDefault(); // already on the home page
    push(260);
    scrollTo({ top: 0 }); // smooth unless the visitor wants less motion (style.css)
  });
  addEventListener('resize', () => {
    if (grab === null) place(0);
  });
}
