import { useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import type { FloorId } from '../data/building';
import { useStore } from '../store';
import { M } from './materials';
import { LOW_POWER, PBox, wx, wz } from './parts';
import { lampsOn, lightPoolTexture } from './time';

const noRay = () => null;
const reduced = () => typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

// ——— Figuras humanas (escala arquitectónica, low-poly)

const LEG = new THREE.CapsuleGeometry(0.068, 0.72, 4, 8).translate(0, -0.43, 0);
const ARM = new THREE.CapsuleGeometry(0.048, 0.56, 4, 8).translate(0, -0.33, 0);
const TORSO = new THREE.CapsuleGeometry(0.17, 0.34, 4, 12);
const HEAD = new THREE.SphereGeometry(0.105, 16, 12);
const HAIR = new THREE.SphereGeometry(0.112, 16, 8, 0, Math.PI * 2, 0, Math.PI * 0.55);

const matCache = new Map<string, THREE.MeshStandardMaterial>();
const mat = (c: string) => {
  let m = matCache.get(c);
  if (!m) { m = new THREE.MeshStandardMaterial({ color: c, roughness: 0.85 }); matCache.set(c, m); }
  return m;
};

export interface Look { shirt: string; pants: string; skin: string; hair: string; h?: number }

const LOOKS: Look[] = [
  { shirt: '#c0643a', pants: '#2f3440', skin: '#e0b896', hair: '#3a2a20' },
  { shirt: '#e8e2d6', pants: '#56606b', skin: '#b98962', hair: '#1f1a17', h: 1.04 },
  { shirt: '#4d6a73', pants: '#d9cdb8', skin: '#f0cfb2', hair: '#9a6a3a', h: 0.96 },
  { shirt: '#2b2a28', pants: '#6b5a48', skin: '#8d5f42', hair: '#141210', h: 1.02 },
  { shirt: '#c9a24a', pants: '#3b3a37', skin: '#e6c2a2', hair: '#5a3b26', h: 0.94 },
  { shirt: '#7a8b5a', pants: '#2a2c33', skin: '#c99a74', hair: '#2a1d16' },
  { shirt: '#b8b2c9', pants: '#45403a', skin: '#f2d6bf', hair: '#c9a777', h: 0.97 },
  { shirt: '#8e3b2e', pants: '#cfc6b6', skin: '#a8754f', hair: '#1a1513', h: 1.03 },
];

type WP = [number, number, number?]; // x, z de planta, espera en segundos al llegar
interface Seg { a: THREE.Vector2; b: THREE.Vector2; t0: number; dur: number; s0: number; wait: boolean; head: number }

function buildRoute(pts: WP[], speed: number) {
  const segs: Seg[] = [];
  let t = 0, s = 0, head = 0;
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i], q = pts[(i + 1) % pts.length];
    const a = new THREE.Vector2(p[0], p[1]), b = new THREE.Vector2(q[0], q[1]);
    const len = a.distanceTo(b);
    if (len > 1e-3) {
      head = Math.atan2(b.x - a.x, -(b.y - a.y));
      const dur = len / speed;
      segs.push({ a, b, t0: t, dur, s0: s, wait: false, head });
      t += dur; s += len;
    }
    const w = q[2];
    if (w) { segs.push({ a: b, b, t0: t, dur: w, s0: s, wait: true, head }); t += w; }
  }
  return { segs, total: t };
}

interface PersonProps {
  look: Look;
  /** Recorrido cerrado; si falta, la persona queda parada en `at` mirando a `face`. */
  route?: WP[];
  speed?: number;
  offset?: number;
  side?: number;
  at?: [number, number];
  face?: [number, number];
  y?: number | ((x: number, z: number) => number);
  run?: boolean;
}

export function Person({ look, route, speed = 1.2, offset = 0, side = 0, at, face, y = 0, run = false }: PersonProps) {
  const root = useRef<THREE.Group>(null);
  const body = useRef<THREE.Group>(null);
  const hipL = useRef<THREE.Group>(null);
  const hipR = useRef<THREE.Group>(null);
  const shL = useRef<THREE.Group>(null);
  const shR = useRef<THREE.Group>(null);
  const plan = useMemo(() => (route ? buildRoute(route, speed) : null), [route, speed]);
  const seed = useMemo(() => Math.random() * 10, []);
  const p = useMemo(() => new THREE.Vector2(), []);

  useFrame(({ clock }) => {
    const g = root.current;
    if (!g) return;
    const time = clock.elapsedTime + seed;
    let moving = false, dist = 0, head = 0;
    if (plan) {
      const t = ((reduced() ? offset : clock.elapsedTime + offset) % plan.total + plan.total) % plan.total;
      const sg = plan.segs.find((s) => t >= s.t0 && t < s.t0 + s.dur) ?? plan.segs[plan.segs.length - 1];
      const k = sg.dur > 0 ? (t - sg.t0) / sg.dur : 0;
      p.lerpVectors(sg.a, sg.b, sg.wait ? 0 : k);
      head = sg.head;
      if (side) { p.x += Math.cos(head) * side; p.y += Math.sin(head) * side; }
      moving = !sg.wait && !reduced();
      dist = sg.s0 + (sg.wait ? 0 : k * sg.a.distanceTo(sg.b));
    } else if (at) {
      p.set(at[0], at[1]);
      if (face) head = Math.atan2(face[0] - at[0], -(face[1] - at[1]));
    }
    const gy = typeof y === 'function' ? y(p.x, p.y) : y;
    g.position.set(wx(p.x), gy, wz(p.y));
    // Giro suave hacia la dirección de marcha.
    let d = head - g.rotation.y;
    d = Math.atan2(Math.sin(d), Math.cos(d));
    g.rotation.y += d * (reduced() ? 1 : 0.18);

    const stride = run ? 2.2 : 1.35;
    const amp = run ? 0.75 : 0.42;
    const ph = (dist / stride) * Math.PI * 2;
    const sw = moving ? Math.sin(ph) * amp : 0;
    const idle = reduced() ? 0 : Math.sin(time * 1.3) * 0.035;
    if (hipL.current) hipL.current.rotation.x = sw;
    if (hipR.current) hipR.current.rotation.x = -sw;
    if (shL.current) { shL.current.rotation.x = -sw * 0.85 + idle; shL.current.rotation.z = -0.06; }
    if (shR.current) { shR.current.rotation.x = sw * 0.85 - idle; shR.current.rotation.z = 0.06; }
    if (body.current) {
      body.current.position.y = moving ? Math.abs(Math.cos(ph)) * (run ? 0.07 : 0.035) : Math.sin(time * 1.1) * 0.006;
      body.current.rotation.x = run && moving ? 0.12 : 0;
      body.current.rotation.z = moving ? 0 : Math.sin(time * 0.7) * 0.012;
    }
  });

  const sh = !LOW_POWER;
  const s = look.h ?? 1;
  return (
    <group ref={root} scale={s}>
      <group ref={body}>
        <group ref={hipL} position={[-0.09, 0.88, 0]}>
          <mesh geometry={LEG} material={mat(look.pants)} castShadow={sh} raycast={noRay} />
        </group>
        <group ref={hipR} position={[0.09, 0.88, 0]}>
          <mesh geometry={LEG} material={mat(look.pants)} castShadow={sh} raycast={noRay} />
        </group>
        <mesh geometry={TORSO} material={mat(look.shirt)} position={[0, 1.2, 0]} scale={[1, 1, 0.62]} castShadow={sh} raycast={noRay} />
        <group ref={shL} position={[-0.215, 1.46, 0]}>
          <mesh geometry={ARM} material={mat(look.shirt)} castShadow={sh} raycast={noRay} />
        </group>
        <group ref={shR} position={[0.215, 1.46, 0]}>
          <mesh geometry={ARM} material={mat(look.shirt)} castShadow={sh} raycast={noRay} />
        </group>
        <mesh geometry={HEAD} material={mat(look.skin)} position={[0, 1.66, 0]} castShadow={sh} raycast={noRay} />
        <mesh geometry={HAIR} material={mat(look.hair)} position={[0, 1.675, -0.01]} raycast={noRay} />
      </group>
    </group>
  );
}

// ——— Gente en el exterior

/** Nivel del piso exterior: vereda (−0,06) o patio de acceso (−0,15). */
const groundY = (x: number, z: number) => (z > -4.02 && x > -0.3 && x < 16.6 ? -0.15 : -0.06);

const OUTDOOR: PersonProps[] = [
  { look: LOOKS[0], route: [[-40, -5.0], [52, -5.0], [52, -6.3], [-40, -6.3]], speed: 1.25 },
  { look: LOOKS[1], route: [[-40, -5.0], [52, -5.0], [52, -6.3], [-40, -6.3]], speed: 1.1, offset: 70 },
  { look: LOOKS[3], route: [[58, -4.55], [-48, -4.55], [-48, -6.75], [58, -6.75]], speed: 2.9, run: true, offset: 12 },
  { look: LOOKS[2], route: [[-24, -5.6], [4.45, -5.6], [4.45, -2.7], [2.2, -1.25], [2.2, -0.5, 4], [2.2, -1.25], [4.45, -2.7], [4.45, -5.6], [34, -5.6], [34, -5.95], [-24, -5.95]], speed: 1.05, offset: 18 },
  { look: LOOKS[4], route: [[46, -5.4], [-36, -5.4], [-36, -5.9], [46, -5.9]], speed: 1.0, side: 0.32, offset: 30 },
  { look: LOOKS[5], route: [[46, -5.4], [-36, -5.4], [-36, -5.9], [46, -5.9]], speed: 1.0, side: -0.32, offset: 30 },
  { look: LOOKS[6], at: [6.15, -2.35], face: [6.95, -2.25] },
  { look: LOOKS[7], at: [6.95, -2.25], face: [6.15, -2.35] },
];

/** Gente dentro de cada planta (viaja con el nivel al explotar). */
const INDOOR: Record<FloorId, PersonProps[]> = {
  pb: [
    { look: LOOKS[2], route: [[10.2, 4.4, 2.5], [15.2, 4.4, 2]], speed: 0.9 },
    { look: LOOKS[1], at: [6.5, 4.75], face: [6.5, 2] },
    { look: LOOKS[5], at: [6.1, 2.9], face: [6.4, 4.2] },
  ],
  p1: [
    { look: LOOKS[6], at: [8.6, -0.85], face: [8.4, -4] },
    { look: LOOKS[0], route: [[6.0, 6.75, 3], [9.4, 6.75, 1.5]], speed: 0.8, offset: 2 },
  ],
  p2: [
    { look: LOOKS[7], route: [[13.2, 5.4, 2], [13.4, 10.6, 3]], speed: 0.85 },
    { look: LOOKS[4], at: [14.5, 3.7], face: [17, 3.4] },
  ],
};

export function LevelPeople({ floor }: { floor: FloorId }) {
  const life = useStore((s) => s.life);
  if (!life) return null;
  return <group>{INDOOR[floor].map((p, i) => <Person key={i} {...p} y={0.023} />)}</group>;
}

// ——— Autos

const CAR_BODY = new THREE.BoxGeometry(4.3, 0.62, 1.8);
const CAR_CAB = new THREE.BoxGeometry(2.3, 0.55, 1.62);
const WHEEL = new THREE.CylinderGeometry(0.33, 0.33, 0.24, 18).rotateX(Math.PI / 2);
const LIGHT = new THREE.BoxGeometry(0.06, 0.12, 0.34);
const BEAM = new THREE.PlaneGeometry(8, 3.4).rotateX(-Math.PI / 2);

interface CarDef { color: string; lane: number; dir: 1 | -1; speed: number; offset: number }
const CARS: CarDef[] = [
  { color: '#8a2f22', lane: -9.1, dir: 1, speed: 9.5, offset: 0 },
  { color: '#e8e4dc', lane: -12.1, dir: -1, speed: 8.2, offset: 40 },
  { color: '#2f3a44', lane: -9.1, dir: 1, speed: 10.5, offset: 85 },
  { color: '#5d6a5a', lane: -12.1, dir: -1, speed: 11, offset: 110 },
];
const X0 = -62, X1 = 78;

function Car({ c }: { c: CarDef }) {
  const g = useRef<THREE.Group>(null);
  const wheels = useRef<THREE.Mesh[]>([]);
  const body = useMemo(() => new THREE.MeshStandardMaterial({ color: c.color, roughness: 0.35, metalness: 0.45 }), [c.color]);
  useFrame(({ clock }) => {
    if (!g.current) return;
    const span = X1 - X0;
    const t = reduced() ? c.offset : clock.elapsedTime;
    const d = ((t * c.speed + c.offset) % span + span) % span;
    const x = c.dir === 1 ? X0 + d : X1 - d;
    g.current.position.set(wx(x), -0.15, wz(c.lane));
    const roll = -(t * c.speed) / 0.33;
    wheels.current.forEach((w) => { if (w) w.rotation.z = roll; });
  });
  const sh = !LOW_POWER;
  return (
    <group ref={g} rotation={[0, c.dir === 1 ? 0 : Math.PI, 0]}>
      <mesh geometry={CAR_BODY} material={body} position={[0, 0.58, 0]} castShadow={sh} raycast={noRay} />
      <mesh geometry={CAR_CAB} material={M.carGlass} position={[-0.25, 1.15, 0]} castShadow={sh} raycast={noRay} />
      <mesh geometry={CAR_CAB} material={body} position={[-0.25, 1.43, 0]} scale={[0.92, 0.04, 0.98]} raycast={noRay} />
      {[[1.35, 0.82], [1.35, -0.82], [-1.35, 0.82], [-1.35, -0.82]].map(([x, z], i) => (
        <mesh key={i} ref={(m) => { if (m) wheels.current[i] = m; }} geometry={WHEEL} material={M.tire} position={[x, 0.33, z]} raycast={noRay} />
      ))}
      {[0.6, -0.6].map((z) => (
        <group key={z}>
          <mesh geometry={LIGHT} material={M.headlight} position={[2.16, 0.7, z]} raycast={noRay} />
          <mesh geometry={LIGHT} material={M.taillight} position={[-2.16, 0.72, z]} raycast={noRay} />
        </group>
      ))}
      <mesh geometry={BEAM} material={M.beam} position={[6.2, 0.03, 0]} raycast={noRay} />
    </group>
  );
}

// ——— Alumbrado exterior

const POOL = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
const LAMP_X = [-6, 6.5, 19, 31.5];
const LAMP_Z = -7.05;

function StreetLamps() {
  const lights = useRef<(THREE.PointLight | null)[]>([]);
  useFrame(() => {
    const on = lampsOn();
    lights.current.forEach((l) => { if (l) { l.intensity = on * 32; l.visible = on > 0.01; } });
  });
  return (
    <group>
      {LAMP_X.map((x, i) => (
        <group key={x}>
          <PBox r={[x - 0.07, LAMP_Z - 0.07, x + 0.07, LAMP_Z + 0.07]} y0={-0.06} y1={5.6} m={M.pole} cast={!LOW_POWER} />
          <PBox r={[x - 0.05, LAMP_Z - 1.3, x + 0.05, LAMP_Z]} y0={5.5} y1={5.6} m={M.pole} cast={false} />
          <PBox r={[x - 0.18, LAMP_Z - 1.55, x + 0.18, LAMP_Z - 0.85]} y0={5.42} y1={5.52} m={M.streetLamp} cast={false} />
          {!LOW_POWER && (
            <pointLight ref={(l) => { lights.current[i] = l; }} color="#ffcf8f" intensity={0} distance={18} decay={1.4}
              position={[wx(x), 5.2, wz(LAMP_Z - 1.2)]} />
          )}
          <mesh geometry={POOL} material={M.pool} position={[wx(x), -0.035, wz(LAMP_Z - 1.0)]} scale={[9, 1, 9]} raycast={noRay} />
        </group>
      ))}
      {/* Balizas del sendero del patio */}
      {[[3.55, -2.6], [5.35, -2.6], [0.6, -1.1], [3.9, -0.6]].map(([x, z]) => (
        <group key={`${x}${z}`}>
          <PBox r={[x - 0.06, z - 0.06, x + 0.06, z + 0.06]} y0={-0.15} y1={0.45} m={M.pole} cast={false} />
          <PBox r={[x - 0.065, z - 0.065, x + 0.065, z + 0.065]} y0={0.32} y1={0.42} m={M.streetLamp} cast={false} />
          <mesh geometry={POOL} material={M.pool} position={[wx(x), -0.13, wz(z)]} scale={[2.2, 1, 2.2]} raycast={noRay} />
        </group>
      ))}
    </group>
  );
}

/** Vida urbana del sitio: peatones, autos y alumbrado. */
export function SiteLife() {
  const life = useStore((s) => s.life);
  useMemo(() => {
    const t = lightPoolTexture();
    M.pool.map = t;
    M.beam.map = t;
    M.pool.needsUpdate = M.beam.needsUpdate = true;
  }, []);
  return (
    <group>
      <StreetLamps />
      {life && (
        <>
          {OUTDOOR.map((p, i) => <Person key={i} {...p} y={groundY} />)}
          {CARS.map((c, i) => <Car key={i} c={c} />)}
        </>
      )}
    </group>
  );
}
