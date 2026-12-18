import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame, ThreeEvent } from '@react-three/fiber';
import {
  BUILDING, CORE, FLOORS, FURNITURE, Floor, FloorId, OPENINGS, Rect, Room, WALLS,
  isOutdoor, polyBounds, roomsOf, wallPieces, wallThickness, wallHeight,
} from '../data/building';
import { useStore } from '../store';
import { BASE_LEVEL_COLORS, FLOOR_COLOR, IVORY, LevelMats, M, TERRACOTTA, levelMaterials } from './materials';
import { FurnitureItem, LOW_POWER, PBox, Plant, Tree, UNIT_BOX, wx, wz } from './parts';
import { LevelPeople, SiteLife } from './Life';
import { lampsOn } from './time';

const noRay = () => null;

export const EXPLODE_GAP = 2.8;
export const CUT_H = 1.2;
const LEVEL_INDEX: Record<FloorId, number> = { pb: 0, p1: 1, p2: 2 };
export const reducedMotion = () =>
  typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

/**
 * Desplazamiento vertical animado (vista explotada). `enter` hace que el nivel
 * aparezca cayendo desde arriba la primera vez que se monta.
 */
function useLift(target: number, enter = 0) {
  const ref = useRef<THREE.Group>(null);
  const start = useRef(target + (reducedMotion() ? 0 : enter)).current;
  useFrame((_, dt) => {
    const g = ref.current;
    if (!g) return;
    if (reducedMotion()) g.position.y = target;
    else g.position.y += (target - g.position.y) * Math.min(1, dt * 5);
  });
  return [ref, start] as const;
}

function wallRect(line: 'x' | 'z', at: number, a: number, b: number, t: number): Rect {
  return line === 'z' ? [a, at - t / 2, b, at + t / 2] : [at - t / 2, a, at + t / 2, b];
}

function Slab({ floor, mat }: { floor: Floor; mat: THREE.Material }) {
  const geo = useMemo(() => {
    const [x0, z0, x1, z1] = [0, 0, BUILDING.width, BUILDING.depth];
    const s = new THREE.Shape();
    // Shape en (x, -z) del mundo; al rotar −90° en X la extrusión queda hacia +Y.
    s.moveTo(wx(x0), -wz(z0)); s.lineTo(wx(x1), -wz(z0)); s.lineTo(wx(x1), -wz(z1)); s.lineTo(wx(x0), -wz(z1)); s.closePath();
    if (floor.id !== 'pb') {
      const [hx0, hz0, hx1, hz1] = CORE.hole;
      const h = new THREE.Path();
      h.moveTo(wx(hx0), -wz(hz0)); h.lineTo(wx(hx0), -wz(hz1)); h.lineTo(wx(hx1), -wz(hz1)); h.lineTo(wx(hx1), -wz(hz0)); h.closePath();
      s.holes.push(h);
    }
    const g = new THREE.ExtrudeGeometry(s, { depth: BUILDING.slab, bevelEnabled: false });
    g.rotateX(-Math.PI / 2);
    return g;
  }, [floor.id]);
  return <mesh geometry={geo} material={mat} position={[0, -BUILDING.slab, 0]} castShadow receiveShadow />;
}

function Stair({ rise, wallH, maxH }: { rise: number; wallH: number; maxH: number }) {
  const n = Math.round(rise / 0.175);
  const r = rise / n;
  const n1 = Math.ceil(n / 2);
  const n2 = n - n1;
  const [ax0, az0, ax1, az1] = CORE.stairA;
  const [bx0, , bx1] = CORE.stairB;
  const t1 = (az1 - az0) / n1;
  const t2 = (az1 - az0) / n2;
  const steps: JSX.Element[] = [];
  for (let i = 0; i < n1; i++) {
    const top = (i + 1) * r;
    if (top > maxH + 0.05) break;
    steps.push(<PBox key={`a${i}`} r={[ax0, az0 + i * t1, ax1, az0 + (i + 1) * t1]} y0={Math.max(0, top - 0.22)} y1={top} m={M.concrete} cast={!LOW_POWER} />);
  }
  for (let j = 0; j < n2; j++) {
    const top = (n1 + j + 1) * r;
    if (top > maxH + 0.05) break;
    steps.push(<PBox key={`b${j}`} r={[bx0, az1 - (j + 1) * t2, bx1, az1 - j * t2]} y0={top - 0.22} y1={top} m={M.concrete} cast={!LOW_POWER} />);
  }
  const [lx0, lz0, lx1, lz1] = CORE.landing;
  return (
    <group>
      {steps}
      {n1 * r <= maxH + 0.05 && <PBox r={[lx0, lz0, lx1, lz1]} y0={n1 * r - 0.22} y1={n1 * r} m={M.concrete} />}
      {/* alma central entre tramos */}
      <PBox r={[1.27, az0, 1.33, az1]} y0={0} y1={Math.min(wallH, 1.0)} m={M.frame} cast={false} />
    </group>
  );
}

function Lift({ h }: { h: number }) {
  const [x0, z0, x1, z1] = CORE.lift;
  return (
    <group>
      <PBox r={[x0, z0, x1, z1]} y0={0} y1={h} m={M.metal} />
      <PBox r={[x0 + 0.35, z0 - 0.02, x1 - 0.35, z0]} y0={0} y1={Math.min(h, 2.1)} m={M.liftDoor} cast={false} />
    </group>
  );
}

function Openings3D({ floor, maxH }: { floor: FloorId; maxH: number }) {
  const items: JSX.Element[] = [];
  for (const o of OPENINGS) {
    if (o.floor !== floor || o.kind === 'door' || o.kind === 'pass') continue;
    const wall = WALLS.find((w) => w.floor === floor && w.line === o.line && Math.abs(w.at - o.at) < 1e-6 && o.from >= w.from - 1e-6 && o.to <= w.to + 1e-6);
    const H = Math.min(wall ? wallHeight(wall) : 3, maxH);
    if (o.sill >= H) continue;
    const top = Math.min(o.head, H);
    const ft = 0.06;
    const R = (a: number, b: number, t: number) => wallRect(o.line, o.at, a, b, t);
    items.push(<PBox key={o.id + 'g'} r={R(o.from, o.to, 0.03)} y0={o.sill} y1={top} m={M.glass} cast={false} receive={false} />);
    items.push(<PBox key={o.id + 'l'} r={R(o.from, o.from + ft, 0.1)} y0={o.sill} y1={top} m={M.frame} cast={false} />);
    items.push(<PBox key={o.id + 'r'} r={R(o.to - ft, o.to, 0.1)} y0={o.sill} y1={top} m={M.frame} cast={false} />);
    if (o.sill > 0) items.push(<PBox key={o.id + 'b'} r={R(o.from, o.to, 0.12)} y0={o.sill} y1={o.sill + ft} m={M.frame} cast={false} />);
    if (o.head <= H) items.push(<PBox key={o.id + 't'} r={R(o.from, o.to, 0.1)} y0={o.head - ft} y1={o.head} m={M.frame} cast={false} />);
    if (o.kind === 'slider' || o.kind === 'entry') {
      const mid = (o.from + o.to) / 2;
      items.push(<PBox key={o.id + 'm'} r={R(mid - 0.03, mid + 0.03, 0.1)} y0={o.sill} y1={top} m={M.frame} cast={false} />);
    }
  }
  return <group>{items}</group>;
}

function Walls3D({ floor, mats, maxH, cut }: { floor: FloorId; mats: LevelMats; maxH: number; cut: boolean }) {
  const items: JSX.Element[] = [];
  WALLS.filter((w) => w.floor === floor).forEach((w, wi) => {
    const t = wallThickness(w);
    const m = w.kind === 'int' ? mats.intWall : mats.extWall;
    const fullH = wallHeight(w);
    wallPieces(w, maxH).forEach((p, pi) => {
      const r = wallRect(w.line, w.at, p.a, p.b, t);
      items.push(<PBox key={`${wi}-${pi}`} r={r} y0={p.y0} y1={p.y1} m={m} />);
      // Poché de corte: tapa grafito donde el muro fue seccionado.
      if (cut && p.y1 >= maxH - 1e-6 && fullH > maxH) {
        items.push(<PBox key={`${wi}-${pi}c`} r={r} y0={p.y1} y1={p.y1 + 0.015} m={M.cap} cast={false} />);
      }
    });
  });
  return <group>{items}</group>;
}

function Balconies({ floor, mats, cut }: { floor: FloorId; mats: LevelMats; cut: boolean }) {
  const rooms = roomsOf(floor).filter((r) => r.kind === 'ext');
  const out: JSX.Element[] = [];
  for (const r of rooms) {
    const [x0, z0, x1, z1] = polyBounds(r.poly);
    if (z0 >= 0 && z1 <= BUILDING.depth) continue; // la terraza está sobre la losa
    out.push(<PBox key={r.id + 's'} r={[x0, z0, x1, z1]} y0={-0.25} y1={0} m={mats.slab} />);
    const outer = z0 < 0 ? z0 : z1;
    const railH = cut ? Math.min(1.05, CUT_H) : 1.05;
    const rails: Rect[] = [
      [x0, outer - 0.02, x1, outer + 0.02],
      [x0 - 0.02, Math.min(z0, z1), x0 + 0.02, Math.max(z0, z1)],
      [x1 - 0.02, Math.min(z0, z1), x1 + 0.02, Math.max(z0, z1)],
    ];
    rails.forEach((rr, i) => {
      out.push(<PBox key={`${r.id}g${i}`} r={rr} y0={0} y1={railH} m={M.railGlass} cast={false} receive={false} />);
      out.push(<PBox key={`${r.id}t${i}`} r={[rr[0] - 0.02, rr[1] - 0.02, rr[2] + 0.02, rr[3] + 0.02]} y0={railH} y1={railH + 0.04} m={M.frame} cast={false} />);
    });
  }
  return <group>{out}</group>;
}

const FIN_X = Array.from({ length: 11 }, (_, i) => 0.18 + i * 0.415);
function Fins({ y0, y1, skip }: { y0: number; y1: number; skip?: [number, number] }) {
  return (
    <group>
      {FIN_X.filter((x) => !skip || x + 0.14 < skip[0] || x > skip[1]).map((x) => (
        <PBox key={x} r={[x, -0.58, x + 0.14, -0.26]} y0={y0} y1={y1} m={M.terracotta} />
      ))}
    </group>
  );
}

function RoomFloor({ room, interactive }: { room: Room; interactive: boolean }) {
  const selected = useStore((s) => s.room === room.id);
  const hovered = useStore((s) => s.hoverRoom === room.id);
  const mat = useMemo(() => new THREE.MeshStandardMaterial({ color: FLOOR_COLOR[room.kind], roughness: 0.8 }), [room.kind]);
  useEffect(() => {
    const base = new THREE.Color(FLOOR_COLOR[room.kind]);
    const t = new THREE.Color(TERRACOTTA);
    mat.color.copy(selected ? t : hovered && interactive ? base.clone().lerp(t, 0.45) : base);
    mat.emissive.set(selected ? TERRACOTTA : '#000000');
    mat.emissiveIntensity = selected ? 0.45 : 0;
  }, [selected, hovered, interactive, mat, room.kind]);
  const [x0, z0, x1, z1] = polyBounds(room.poly);
  const base = room.kind === 'patio' ? -0.15 : 0;
  return (
    <mesh
      geometry={UNIT_BOX}
      material={mat}
      position={[wx((x0 + x1) / 2), base + 0.012, wz((z0 + z1) / 2)]}
      scale={[x1 - x0 - 0.02, 0.022, z1 - z0 - 0.02]}
      receiveShadow
      userData={{ roomId: room.id }}
    />
  );
}

function RoomGlow({ floor }: { floor: FloorId }) {
  const room = useStore((s) => s.room);
  const light = useRef<THREE.PointLight>(null);
  const r = roomsOf(floor).find((x) => x.id === room);
  useFrame(({ clock }) => {
    if (light.current) light.current.intensity = reducedMotion() ? 9 : 8 + Math.sin(clock.elapsedTime * 2.4) * 2;
  });
  if (!r) return null;
  const [x0, z0, x1, z1] = polyBounds(r.poly);
  return <pointLight ref={light} color="#ffb07a" distance={7} decay={1.6} position={[wx((x0 + x1) / 2), 1.6, wz((z0 + z1) / 2)]} />;
}

const LIT_KINDS = new Set(['living', 'common', 'bed', 'kitchen']);

/** Plafones de techo por ambiente y luz cálida interior que se enciende al atardecer. */
function RoomLamps({ floor, wallH, fixtures }: { floor: FloorId; wallH: number; fixtures: boolean }) {
  const lights = useRef<(THREE.PointLight | null)[]>([]);
  useFrame(() => {
    const on = lampsOn();
    lights.current.forEach((l) => { if (l) l.intensity = on * 7; });
  });
  const rooms = roomsOf(floor).filter((r) => !isOutdoor(r));
  let li = 0;
  return (
    <group>
      {rooms.map((r) => {
        const [x0, z0, x1, z1] = polyBounds(r.poly);
        const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
        const s = Math.min(0.32, Math.min(x1 - x0, z1 - z0) * 0.12);
        const lit = !LOW_POWER && LIT_KINDS.has(r.kind);
        const idx = lit ? li++ : -1;
        return (
          <group key={r.id}>
            {fixtures && (
              <mesh geometry={UNIT_BOX} material={M.lamp} position={[wx(cx), wallH - 0.03, wz(cz)]} scale={[s * 2, 0.04, s * 2]} raycast={noRay} />
            )}
            {lit && (
              <pointLight ref={(l) => { lights.current[idx] = l; }} color="#ffc489" intensity={0} distance={8} decay={1.5}
                position={[wx(cx), Math.min(wallH - 0.45, 2.3), wz(cz)]} />
            )}
          </group>
        );
      })}
    </group>
  );
}

/** Luces embutidas bajo la marquesina del acceso. */
function CanopyLights() {
  const light = useRef<THREE.PointLight>(null);
  useFrame(() => { if (light.current) light.current.intensity = lampsOn() * 6; });
  return (
    <group>
      {[1.2, 2.2, 3.2].map((x) => (
        <PBox key={x} r={[x - 0.1, -0.85, x + 0.1, -0.65]} y0={2.72} y1={2.75} m={M.lamp} cast={false} receive={false} />
      ))}
      {!LOW_POWER && <pointLight ref={light} color="#ffc98f" intensity={0} distance={7} decay={1.4} position={[wx(2.2), 2.4, wz(-0.8)]} />}
      <mesh position={[wx(2.2), -0.13, wz(-0.9)]} rotation={[-Math.PI / 2, 0, 0]} scale={[5, 3.4, 1]} material={M.pool} raycast={noRay}>
        <planeGeometry args={[1, 1]} />
      </mesh>
    </group>
  );
}

type LevelMode = 'full' | 'active' | 'context';

function Level({ floor, mode, cut, lift }: { floor: Floor; mode: LevelMode; cut: boolean; lift: number }) {
  const [ref, startY] = useLift(floor.elev + lift, 5 + LEVEL_INDEX[floor.id] * 2.5);
  const mats = useMemo(levelMaterials, []);
  const hoverFloor = useStore((s) => s.hoverFloor);
  const sel = useStore((s) => s.floor);
  const setFloor = useStore((s) => s.setFloor);
  const setRoom = useStore((s) => s.setRoom);
  const setHoverRoom = useStore((s) => s.setHoverRoom);
  const setHoverFloor = useStore((s) => s.setHoverFloor);
  const active = mode === 'active';
  const sectioned = active && cut;
  const maxH = sectioned ? CUT_H : Infinity;

  useEffect(() => {
    const glow = sel === 'all' && hoverFloor === floor.id;
    const dim = mode === 'context' ? 0.38 : 0;
    (Object.keys(BASE_LEVEL_COLORS) as (keyof LevelMats)[]).forEach((k) => {
      const m = mats[k];
      m.color.set(BASE_LEVEL_COLORS[k]).lerp(IVORY, dim);
      m.emissive.set(glow ? TERRACOTTA : '#000000');
      m.emissiveIntensity = glow ? 0.22 : 0;
    });
  }, [hoverFloor, sel, mode, floor.id, mats]);

  const roomOf = (e: ThreeEvent<PointerEvent | MouseEvent>) => {
    let o: THREE.Object3D | null = e.object;
    while (o) {
      if (o.userData?.roomId) return o.userData.roomId as string;
      o = o.parent;
    }
    return null;
  };

  const onClick = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation();
    if (e.delta > 6) return; // fue un arrastre para girar
    if (!active) return setFloor(floor.id);
    const id = roomOf(e);
    if (id) setRoom(id);
  };
  const onMove = (e: ThreeEvent<PointerEvent>) => {
    e.stopPropagation();
    if (active) {
      const id = roomOf(e);
      setHoverRoom(id);
      document.body.style.cursor = id ? 'pointer' : 'grab';
    } else {
      setHoverFloor(floor.id);
      document.body.style.cursor = 'pointer';
    }
  };
  const onOut = () => {
    setHoverRoom(null);
    setHoverFloor(null);
    document.body.style.cursor = '';
  };

  const rooms = roomsOf(floor.id);
  const wallH = floor.h - BUILDING.slab;
  return (
    <group ref={ref} position={[0, startY, 0]} onClick={onClick} onPointerMove={onMove} onPointerOut={onOut}>
      <Slab floor={floor} mat={mats.slab} />
      {rooms.map((r) => (
        <group key={r.id} userData={{ roomId: r.id }}>
          <RoomFloor room={r} interactive={active} />
          {(FURNITURE[r.id] || []).map((f, i) => (
            <group key={i} position={[0, r.kind === 'patio' ? -0.14 : 0, 0]}>
              <FurnitureItem f={f} cut={sectioned} />
            </group>
          ))}
        </group>
      ))}
      <Walls3D floor={floor.id} mats={mats} maxH={maxH} cut={sectioned} />
      <Openings3D floor={floor.id} maxH={maxH} />
      <Balconies floor={floor.id} mats={mats} cut={sectioned} />
      <group userData={{ roomId: `${floor.id}-nucleo` }}>
        <Stair rise={floor.h} wallH={wallH} maxH={maxH} />
        <Lift h={sectioned ? CUT_H : wallH} />
      </group>
      {floor.id === 'pb' ? (
        <>
          <Fins y0={-0.16} y1={2.75} skip={[0.9, 3.5]} />
          <PBox r={[-0.1, -1.45, 4.6, 0]} y0={2.75} y1={2.95} m={M.terracotta} />
          <CanopyLights />
        </>
      ) : (
        !sectioned && <Fins y0={-BUILDING.slab} y1={wallH} />
      )}
      {active && <RoomGlow floor={floor.id} />}
      <RoomLamps floor={floor.id} wallH={wallH} fixtures={!sectioned} />
      <LevelPeople floor={floor.id} />
    </group>
  );
}

function Roof({ lift }: { lift: number }) {
  const [ref, startY] = useLift(BUILDING.roofElev + lift, 12);
  const setFloor = useStore((s) => s.setFloor);
  const mats = useMemo(levelMaterials, []);
  const p = BUILDING.parapet;
  const t = 0.2;
  return (
    <group ref={ref} position={[0, startY, 0]}
      onClick={(e) => { e.stopPropagation(); if (e.delta <= 6) setFloor('p2'); }}>
      <PBox r={[0, 0, 12, 12]} y0={-0.3} y1={0} m={mats.slab} />
      <PBox r={[0.1, 0.1, 11.9, 11.9]} y0={0} y1={0.06} m={M.gravel} cast={false} />
      <PBox r={[-0.125, -0.125, 12.125, t - 0.125]} y0={0} y1={p} m={mats.extWall} />
      <PBox r={[-0.125, 11.925 - t + 0.2, 12.125, 12.125]} y0={0} y1={p} m={mats.extWall} />
      <PBox r={[-0.125, 0, t - 0.125, 12]} y0={0} y1={p} m={mats.extWall} />
      <PBox r={[12.125 - t, 0, 12.125, 12]} y0={0} y1={p} m={mats.extWall} />
      {/* Volumen técnico: salida de escalera y sala de máquinas del ascensor */}
      <PBox r={[0.1, 4.4, 4.5, 11.9]} y0={0} y1={2.6} m={mats.extWall} />
      <PBox r={[4.5, 5.2, 4.53, 6.1]} y0={0} y1={2.1} m={M.frame} cast={false} />
      <PBox r={[0, 4.3, 4.6, 12.0]} y0={2.6} y1={2.72} m={M.concrete} />
      {/* Equipos */}
      <PBox r={[7, 8.6, 8.1, 9.3]} y0={0.06} y1={0.8} m={M.metal} />
      <PBox r={[8.5, 8.6, 9.6, 9.3]} y0={0.06} y1={0.8} m={M.metal} />
      <Fins y0={-0.3} y1={p} />
    </group>
  );
}

const LANE_DASHES = Array.from({ length: 24 }, (_, i) => -60 + i * 6);

function Site() {
  return (
    <group>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.16, 0]} receiveShadow>
        <planeGeometry args={[140, 140]} />
        <meshStandardMaterial color="#ebe5da" roughness={1} />
      </mesh>
      <PBox r={[-62, -7.2, 78, -4]} y0={-0.16} y1={-0.06} m={M.sidewalk} cast={false} />
      <PBox r={[-62, -7.32, 78, -7.2]} y0={-0.16} y1={-0.04} m={M.concrete} cast={false} />
      <PBox r={[-62, -15.2, 78, -7.32]} y0={-0.16} y1={-0.15} m={M.street} cast={false} />
      {LANE_DASHES.map((x) => (
        <PBox key={x} r={[x, -10.68, x + 2.4, -10.54]} y0={-0.15} y1={-0.145} m={M.white} cast={false} />
      ))}
      <SiteLife />
      <PBox r={[0, -4, 9, 0]} y0={-0.16} y1={-0.15} m={M.pavers} cast={false} />
      <PBox r={[9, -4, 16.6, -0.3]} y0={-0.16} y1={-0.02} m={M.soil} cast={false} />
      <PBox r={[-4, -4, -0.3, 13]} y0={-0.16} y1={-0.12} m={M.lawn} cast={false} />
      <PBox r={[16.3, -4, 21, 13]} y0={-0.16} y1={-0.12} m={M.lawn} cast={false} />
      <PBox r={[-4, 12.3, 21, 16]} y0={-0.16} y1={-0.12} m={M.lawn} cast={false} />
      {[10.2, 11.6, 14.2, 15.5].map((x, i) => <Plant key={x} x={x} z={-2 + (i % 2) * 0.9} s={0.8} y={-0.1} />)}
      <Tree x={-2} z={-2.4} h={6.2} />
      <Tree x={12.9} z={-2.3} h={5.2} />
      <Tree x={18.6} z={9.5} h={6.8} />
      <Tree x={-2.4} z={11} h={5.6} />
      {/* Arbolado de vereda */}
      {[-30, -18, 0.6, 12.8, 25, 38, 50].map((x, i) => <Tree key={x} x={x} z={-6.95} h={5 + (i % 3) * 0.7} />)}
    </group>
  );
}

export default function Building() {
  const floor = useStore((s) => s.floor);
  const cut = useStore((s) => s.cut);
  const exploded = useStore((s) => s.exploded);
  const activeIdx = floor === 'all' ? 3 : LEVEL_INDEX[floor];
  const gap = floor === 'all' && exploded ? EXPLODE_GAP : 0;
  return (
    <group>
      <Site />
      {FLOORS.map((f) => {
        const idx = LEVEL_INDEX[f.id];
        if (idx > activeIdx) return null;
        const mode: LevelMode = floor === 'all' ? 'full' : idx === activeIdx ? 'active' : 'context';
        return <Level key={f.id} floor={f} mode={mode} cut={cut} lift={idx * gap} />;
      })}
      {floor === 'all' && <Roof lift={3 * gap} />}
    </group>
  );
}

export function topOf(floor: 'all' | FloorId, exploded: boolean) {
  if (floor === 'all') return BUILDING.roofElev + 2.7 + (exploded ? 3 * EXPLODE_GAP : 0);
  const f = FLOORS.find((x) => x.id === floor)!;
  return f.elev + f.h;
}

export { isOutdoor };
