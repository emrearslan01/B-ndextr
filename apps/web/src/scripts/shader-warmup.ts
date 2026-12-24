// Three.js r149 waits for the graphics card after each shader program it creates. For the
// materials of the binder that adds up to seconds in which the page cannot move.

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Three = any;

const ACTIVE_UNIFORMS = 0x8b86;
const ACTIVE_ATTRIBUTES = 0x8b89;
const PATIENCE = 8000; // ms

/**
 * Compiles every program that `draw` needs in a second, throwaway context without waiting for
 * any of them, and resolves when the graphics card is done. The browser keeps the results, so
 * the real renderer gets its programs at once. Where this is not possible it does nothing.
 */
export async function warmUpShaders(T: Three, draw: (renderer: Three) => void): Promise<void> {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 1;
  const renderer = new T.WebGLRenderer({ canvas, antialias: true, alpha: true });
  const gl: WebGL2RenderingContext = renderer.getContext();
  const parallel = gl.getExtension('KHR_parallel_shader_compile');
  try {
    if (!parallel) return;
    renderer.debug.checkShaderErrors = false;
    // Using a program, or asking what it needs, would wait for it. This context shows nothing, so it does neither.
    const ask = gl.getProgramParameter.bind(gl);
    const programs: WebGLProgram[] = [];
    const link = gl.linkProgram.bind(gl);
    gl.linkProgram = (p) => { programs.push(p); link(p); };
    gl.getProgramParameter = (p, what) => (what === ACTIVE_UNIFORMS || what === ACTIVE_ATTRIBUTES ? 0 : ask(p, what));
    gl.useProgram = gl.drawArrays = gl.drawElements = gl.drawArraysInstanced = gl.drawElementsInstanced = () => {};
    gl.deleteProgram = () => {}; // keep them until they are done; losing the context below frees them
    draw(renderer);
    const until = performance.now() + PATIENCE;
    while (performance.now() < until && !programs.every((p) => ask(p, parallel.COMPLETION_STATUS_KHR))) {
      await new Promise((r) => setTimeout(r, 40));
    }
  } catch (e) {
    console.warn('BINDEX shader warm-up skipped', e);
  } finally {
    renderer.dispose();
    renderer.forceContextLoss();
  }
}
