/** Detección de WebGL. El hash #sin-webgl fuerza el modo sin 3D para probar el plano solo. */
export function hasWebGL() {
  if (typeof window === 'undefined') return false;
  if (location.hash === '#sin-webgl') return false;
  try {
    const c = document.createElement('canvas');
    return !!(window.WebGLRenderingContext && (c.getContext('webgl2') || c.getContext('webgl')));
  } catch {
    return false;
  }
}
export const GL_OK = hasWebGL();
