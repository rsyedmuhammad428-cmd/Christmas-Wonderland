/**
 * Cheap capability check: does the browser expose WebGL at all?
 *
 * Deliberately does NOT create a test context. That cost ~40 ms on boot (measured) and then three
 * created a second, real context anyway. If real context creation fails (blocklisted GPU,
 * --disable-3d-apis, context loss), the error boundary in App.tsx falls back to the poster.
 */
export function hasWebGL(): boolean {
  return typeof window !== 'undefined' && ('WebGL2RenderingContext' in window || 'WebGLRenderingContext' in window)
}
