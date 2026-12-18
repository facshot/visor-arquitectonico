import * as THREE from 'three';
import type { TodId } from '../store';

/**
 * Hora del día animada. `v` va de 0 (día) a 1 (atardecer) a 2 (noche) y se interpola
 * suavemente en cada cuadro; todos los efectos leen de acá sin re-renderizar React.
 */
export const TOD = { v: 0 };
export const TOD_VALUE: Record<TodId, number> = { dia: 0, tarde: 1, noche: 2 };

export const smooth = (a: number, b: number, x: number) => {
  const t = THREE.MathUtils.clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};

/** 0 de día, 1 de noche. */
export const nightness = () => smooth(1, 2, TOD.v);
/** Encendido de luces artificiales: empieza al atardecer. */
export const lampsOn = () => smooth(0.55, 1.7, TOD.v);

/** Interpola tres valores clave (día, atardecer, noche) según TOD.v. */
export function key3(a: number, b: number, c: number, v = TOD.v) {
  return v < 1 ? THREE.MathUtils.lerp(a, b, v) : THREE.MathUtils.lerp(b, c, v - 1);
}

const tmpA = new THREE.Color();
export function color3(out: THREE.Color, a: string, b: string, c: string, v = TOD.v) {
  if (v < 1) return out.set(a).lerp(tmpA.set(b), v);
  return out.set(b).lerp(tmpA.set(c), v - 1);
}

export function vec3k(out: THREE.Vector3, a: number[], b: number[], c: number[], v = TOD.v) {
  return out.set(key3(a[0], b[0], c[0], v), key3(a[1], b[1], c[1], v), key3(a[2], b[2], c[2], v));
}

/** Textura radial para charcos de luz en el piso (faroles, faros, apliques). */
let poolTex: THREE.CanvasTexture | null = null;
export function lightPoolTexture() {
  if (poolTex) return poolTex;
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d')!;
  const grad = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.35, 'rgba(255,255,255,0.45)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 128, 128);
  poolTex = new THREE.CanvasTexture(c);
  poolTex.colorSpace = THREE.SRGBColorSpace;
  return poolTex;
}
