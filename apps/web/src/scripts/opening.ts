const PATIENCE = 2500; // ms: on a slow line the gallery does not wait longer for its pictures
const CALM = 1000; // ms: nor longer than this for a busy page

/** Resolves after a few frames in a row without delay. */
async function calm(): Promise<void> {
  const until = performance.now() + CALM;
  let last = await frame();
  for (let good = 0; good < 5 && last < until; ) {
    const now = await frame();
    good = now - last < 26 ? good + 1 : 0;
    last = now;
  }
}
const frame = (): Promise<number> => new Promise((r) => requestAnimationFrame(r));

export interface Opening {
  /** Resolves when all capsules stand still, and keeps them there until `go`. */
  hold(): Promise<void>;
  go(): void;
}

/**
 * The gallery of the opening (home.css) starts when its pictures and the fonts are ready, so
 * nothing pops in half way. Preparing the 3D view keeps the page and the graphics card busy
 * for a moment: that work waits for `hold`, when nothing moves that could stutter.
 */
export function initOpening(gallery: HTMLElement | null): Opening {
  if (!gallery) return { hold: async () => {}, go: () => {} };
  const ready = Promise.allSettled([document.fonts.ready, ...[...document.querySelectorAll<HTMLImageElement>('.hm-hero img')].map((i) => i.decode())]);
  const started = Promise.race([ready, new Promise((r) => setTimeout(r, PATIENCE))])
    .then(calm)
    .then(() => gallery.classList.add('is-on'));

  /** All capsules are in place, or nobody sees them. */
  const still = (): boolean => {
    const last = [...gallery.querySelectorAll('.hm-cell')].at(-1)?.getAnimations()[0];
    if (!last || last.playState !== 'running') return true; // reduced motion, out of sight or under the mouse
    const at = (Number(last.currentTime ?? 0) / Number(last.effect!.getTiming().duration)) % 1;
    return at > 0.42 && at < 0.6;
  };
  return {
    async hold() {
      await started;
      await frame();
      while (!still()) await new Promise((r) => setTimeout(r, 50));
      gallery.classList.add('is-held');
    },
    go: () => gallery.classList.remove('is-held'),
  };
}
