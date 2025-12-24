/**
 * Deck performance helpers — machines that rasterize WebGL on the CPU
 * (SwiftShader, llvmpipe, blocklisted drivers) can't push the 3D stage at
 * frame rate. Detect them once so the map can hand the stage to the 2D
 * engine and the page can drop its blur-heavy glass instead of crawling.
 */

/** true when the given GL context reports a software rasterizer */
export function isSoftwareRaster(gl: WebGLRenderingContext | WebGL2RenderingContext): boolean {
  try {
    const dbg = gl.getExtension("WEBGL_debug_renderer_info");
    const renderer = String(
      gl.getParameter(dbg ? (dbg as { UNMASKED_RENDERER_WEBGL: number }).UNMASKED_RENDERER_WEBGL : gl.RENDERER)
    );
    return /swiftshader|llvmpipe|softpipe|software|basic render|virgl/i.test(renderer);
  } catch {
    return false; // renderer string hidden — assume hardware and let the governor decide
  }
}

/** strip the backdrop-blur effects for the rest of this session (idempotent) */
export function applyPerfDeck(): void {
  if (typeof document === "undefined") return;
  document.documentElement.classList.add("perf-deck");
}
