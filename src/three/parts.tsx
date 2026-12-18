import { useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import type { Furniture, Rect } from '../data/building';
import { M } from './materials';

export const UNIT_BOX = new THREE.BoxGeometry(1, 1, 1);
const UNIT_CYL = new THREE.CylinderGeometry(0.5, 0.42, 1, 14);
const UNIT_BALL = new THREE.IcosahedronGeometry(0.5, 1);

export const LOW_POWER = typeof window !== 'undefined' && Math.min(window.innerWidth, window.innerHeight) < 700;

/** Plano (x, z) del modelo → mundo 3D. El frente (z = 0) mira hacia +Z. */
export const wx = (x: number) => x - 8;
export const wz = (z: number) => 6 - z;

interface BoxProps {
  r: Rect;
  y0: number;
  y1: number;
  m: THREE.Material;
  cast?: boolean;
  receive?: boolean;
}

export function PBox({ r, y0, y1, m, cast = true, receive = true }: BoxProps) {
  const [x0, z0, x1, z1] = r;
  const sx = Math.max(x1 - x0, 0.001), sy = Math.max(y1 - y0, 0.001), sz = Math.max(z1 - z0, 0.001);
  return (
    <mesh
      geometry={UNIT_BOX}
      material={m}
      position={[wx((x0 + x1) / 2), (y0 + y1) / 2, wz((z0 + z1) / 2)]}
      scale={[sx, sy, sz]}
      castShadow={cast}
      receiveShadow={receive}
    />
  );
}

export function Plant({ x, z, s = 0.6, y = 0 }: { x: number; z: number; s?: number; y?: number }) {
  return (
    <group position={[wx(x), y, wz(z)]}>
      <mesh geometry={UNIT_CYL} material={M.pot} position={[0, 0.22, 0]} scale={[s * 0.55, 0.44, s * 0.55]} castShadow={!LOW_POWER} />
      <mesh geometry={UNIT_BALL} material={M.green} position={[0, 0.75, 0]} scale={[s * 1.05, s * 1.25, s * 1.05]} castShadow={!LOW_POWER} />
    </group>
  );
}

/** Árbol con copa que se mece con el viento (pivota en la base del tronco). */
export function Tree({ x, z, h = 6 }: { x: number; z: number; h?: number }) {
  const crown = useRef<THREE.Group>(null);
  const seed = useMemo(() => Math.random() * 10, []);
  useFrame(({ clock }) => {
    const g = crown.current;
    if (!g || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
    const t = clock.elapsedTime + seed;
    g.rotation.z = Math.sin(t * 0.9) * 0.018 + Math.sin(t * 2.3) * 0.006;
    g.rotation.x = Math.sin(t * 0.7 + 1.3) * 0.012;
  });
  return (
    <group position={[wx(x), -0.16, wz(z)]}>
      <mesh geometry={UNIT_CYL} material={M.trunk} position={[0, h * 0.3, 0]} scale={[0.22, h * 0.6, 0.22]} castShadow />
      <group ref={crown}>
        <mesh geometry={UNIT_BALL} material={M.green} position={[0, h * 0.68, 0]} scale={[h * 0.5, h * 0.48, h * 0.5]} castShadow />
        <mesh geometry={UNIT_BALL} material={M.green2} position={[h * 0.12, h * 0.88, -h * 0.06]} scale={[h * 0.34, h * 0.3, h * 0.34]} castShadow />
      </group>
    </group>
  );
}

/** Mobiliario simplificado: misma lista de datos que dibuja el plano. */
export function FurnitureItem({ f, cut }: { f: Furniture; cut: boolean }) {
  const [type, x, z, w, d, side] = f;
  const r: Rect = [x, z, x + w, z + d];
  const c = !LOW_POWER;
  const tall = (h: number) => (cut ? Math.min(h, 1.1) : h);
  const backRect = (t: number): Rect => {
    switch (side) {
      case 'x0': return [x, z, x + t, z + d];
      case 'x1': return [x + w - t, z, x + w, z + d];
      case 'z0': return [x, z, x + w, z + t];
      default: return [x, z + d - t, x + w, z + d];
    }
  };
  switch (type) {
    case 'bed': {
      const foot: Rect = side === 'z1' ? [x, z, x + w, z + d * 0.32] : [x, z + d * 0.68, x + w, z + d];
      const pillowZ = side === 'z1' ? z + d - 0.45 : z + 0.12;
      return (
        <group>
          <PBox r={r} y0={0} y1={0.32} m={M.wood} cast={c} />
          <PBox r={[x + 0.03, z + 0.03, x + w - 0.03, z + d - 0.03]} y0={0.32} y1={0.52} m={M.fabric} cast={c} />
          <PBox r={foot} y0={0.52} y1={0.55} m={M.throw} cast={false} />
          <PBox r={[x + 0.12, pillowZ, x + w / 2 - 0.06, pillowZ + 0.33]} y0={0.52} y1={0.64} m={M.white} cast={false} />
          <PBox r={[x + w / 2 + 0.06, pillowZ, x + w - 0.12, pillowZ + 0.33]} y0={0.52} y1={0.64} m={M.white} cast={false} />
          <PBox r={backRect(0.08)} y0={0} y1={1.0} m={M.wood} cast={c} />
        </group>
      );
    }
    case 'sofa':
    case 'armchair':
      return (
        <group>
          <PBox r={r} y0={0.08} y1={0.42} m={type === 'sofa' ? M.fabric2 : M.fabric} cast={c} />
          <PBox r={backRect(0.2)} y0={0.08} y1={0.82} m={type === 'sofa' ? M.fabric2 : M.fabric} cast={c} />
        </group>
      );
    case 'table': {
      const chairs: Rect[] = [];
      const alongX = w >= d;
      const len = alongX ? w : d;
      const n = Math.max(1, Math.floor(len / 0.62));
      for (let i = 0; i < n; i++) {
        const t = (i + 0.5) / n;
        if (alongX) {
          const cx = x + w * t;
          chairs.push([cx - 0.22, z - 0.5, cx + 0.22, z - 0.06], [cx - 0.22, z + d + 0.06, cx + 0.22, z + d + 0.5]);
        } else {
          const cz = z + d * t;
          chairs.push([x - 0.5, cz - 0.22, x - 0.06, cz + 0.22], [x + w + 0.06, cz - 0.22, x + w + 0.5, cz + 0.22]);
        }
      }
      return (
        <group>
          <PBox r={r} y0={0.71} y1={0.76} m={M.wood} cast={c} />
          <PBox r={[x + w / 2 - 0.08, z + d / 2 - 0.08, x + w / 2 + 0.08, z + d / 2 + 0.08]} y0={0} y1={0.71} m={M.stoneDark} cast={false} />
          {chairs.map((cr, i) => (
            <PBox key={i} r={cr} y0={0} y1={0.46} m={M.woodLight} cast={false} />
          ))}
        </group>
      );
    }
    case 'coffee':
    case 'sideboard':
    case 'bench':
      return <PBox r={r} y0={0} y1={type === 'sideboard' ? 0.75 : type === 'bench' ? 0.45 : 0.36} m={M.wood} cast={c} />;
    case 'counter':
    case 'island':
      return (
        <group>
          <PBox r={r} y0={0} y1={0.86} m={M.white} cast={c} />
          <PBox r={[x - 0.02, z - 0.02, x + w + 0.02, z + d + 0.02]} y0={0.86} y1={0.9} m={M.stoneDark} cast={false} />
        </group>
      );
    case 'wc':
      return <PBox r={r} y0={0} y1={0.42} m={M.white} cast={false} />;
    case 'vanity':
      return (
        <group>
          <PBox r={r} y0={0.2} y1={0.82} m={M.woodLight} cast={false} />
          <PBox r={[x + w * 0.25, z + d * 0.25, x + w * 0.75, z + d * 0.75]} y0={0.82} y1={0.9} m={M.white} cast={false} />
        </group>
      );
    case 'shower': {
      const glass: Rect = w >= d ? [x, z, x + w, z + 0.02] : [x, z, x + 0.02, z + d];
      return (
        <group>
          <PBox r={r} y0={0} y1={0.05} m={M.white} cast={false} />
          <PBox r={glass} y0={0.05} y1={tall(2.0)} m={M.glass} cast={false} receive={false} />
        </group>
      );
    }
    case 'tub':
      return <PBox r={r} y0={0} y1={0.55} m={M.white} cast={c} />;
    case 'wardrobe':
      return <PBox r={r} y0={0} y1={tall(2.1)} m={M.woodLight} cast={c} />;
    case 'shelves':
      return <PBox r={r} y0={0} y1={tall(1.8)} m={M.metal} cast={c} />;
    case 'desk':
      return (
        <group>
          <PBox r={r} y0={0.72} y1={0.76} m={M.wood} cast={c} />
          <PBox r={[x + w / 2 - 0.22, z - 0.5, x + w / 2 + 0.22, z - 0.06]} y0={0} y1={0.46} m={M.fabric2} cast={false} />
        </group>
      );
    case 'reception':
      return (
        <group>
          <PBox r={r} y0={0} y1={1.05} m={M.concrete} cast={c} />
          <PBox r={[x - 0.03, z - 0.03, x + w + 0.03, z + d + 0.03]} y0={1.05} y1={1.1} m={M.wood} cast={false} />
        </group>
      );
    case 'bikes': {
      const n = Math.floor(w / 0.55);
      return (
        <group>
          {Array.from({ length: n }, (_, i) => (
            <PBox key={i} r={[x + i * 0.55 + 0.2, z, x + i * 0.55 + 0.26, z + d]} y0={0.05} y1={0.95} m={M.frame} cast={false} />
          ))}
        </group>
      );
    }
    case 'lounger':
      return (
        <group>
          <PBox r={r} y0={0.1} y1={0.32} m={M.fabric} cast={c} />
          <PBox r={[x, z, x + w, z + 0.45]} y0={0.32} y1={0.62} m={M.fabric} cast={c} />
        </group>
      );
    case 'plant':
      return <Plant x={x + w / 2} z={z + d / 2} s={Math.min(w, d)} />;
    case 'planter': {
      const n = Math.max(1, Math.round(Math.max(w, d) / 0.7));
      return (
        <group>
          <PBox r={r} y0={0} y1={0.5} m={M.concrete} cast={c} />
          {Array.from({ length: n }, (_, i) => {
            const t = (i + 0.5) / n;
            const px = w >= d ? x + w * t : x + w / 2;
            const pz = w >= d ? z + d / 2 : z + d * t;
            const s = Math.min(w, d) * 0.9 + 0.15;
            return (
              <mesh key={i} geometry={UNIT_BALL} material={i % 2 ? M.green2 : M.green}
                position={[wx(px), 0.62, wz(pz)]} scale={[s, s * 0.8, s]} castShadow={c} />
            );
          })}
        </group>
      );
    }
    case 'pergola': {
      if (cut) return null;
      const slats = Math.floor(d / 0.35);
      return (
        <group>
          {[[x, z], [x + w - 0.1, z], [x, z + d - 0.1], [x + w - 0.1, z + d - 0.1]].map(([px, pz], i) => (
            <PBox key={i} r={[px, pz, px + 0.1, pz + 0.1]} y0={0} y1={2.55} m={M.frame} />
          ))}
          <PBox r={[x, z, x + 0.1, z + d]} y0={2.45} y1={2.6} m={M.frame} />
          <PBox r={[x + w - 0.1, z, x + w, z + d]} y0={2.45} y1={2.6} m={M.frame} />
          {Array.from({ length: slats }, (_, i) => (
            <PBox key={i} r={[x - 0.1, z + 0.15 + i * 0.35, x + w + 0.1, z + 0.23 + i * 0.35]} y0={2.6} y1={2.72} m={M.terracotta} />
          ))}
        </group>
      );
    }
    default:
      return null;
  }
}
