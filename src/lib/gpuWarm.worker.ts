/// <reference lib="webworker" />
/**
 * Warms the page's GPU connection off the main thread, and reports which GPU it is.
 *
 * 1. The first WebGL context a page creates pays a one-time browser cost (setting up the channel
 *    to the GPU process): measured 150–370 ms on the test laptop, all of it a main-thread long task.
 *    The channel is shared per renderer process, so creating a throwaway context here first drops the
 *    main thread's real getContext to ~20 ms (measured, Phase 3).
 * 2. The renderer string lets the app avoid starting integrated GPUs on the high tier
 *    (see quality/gpuClass.ts).
 */
let ok = false
let renderer = ''
try {
  const gl = new OffscreenCanvas(1, 1).getContext('webgl2') as WebGL2RenderingContext | null
  ok = !!gl
  if (gl) {
    const ext = gl.getExtension('WEBGL_debug_renderer_info')
    renderer = String(ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER))
  }
} catch {
  ok = false
}
postMessage({ ok, renderer })
