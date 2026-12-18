import { KeyboardEvent, useEffect, useRef, useState } from 'react';
import {
  BUILDING, CORE, FURNITURE, FloorId, Furniture, OPENINGS, Opening, Rect, Room, WALLS, Wall,
  floorById, fmt, fmtLevel, openingsOnWall, polyBounds, polyCentroid, roomArea, roomsOf, wallThickness,
} from '../data/building';
import { useStore } from '../store';

// Ventana del dibujo, en metros de planta.
const VX0 = -1.9, VX1 = 17.9, ZTOP = 14.7, ZBOT = -5.1;
const VW = VX1 - VX0, VH = ZTOP - ZBOT;
const X = (x: number) => x;
const Y = (z: number) => ZTOP - z;

const INK = 'var(--ink)';
const LINE = 'var(--plan-line)';

function rectPath([x0, z0, x1, z1]: Rect) {
  return `M${X(x0)} ${Y(z0)}H${X(x1)}V${Y(z1)}H${X(x0)}Z`;
}
const poly = (r: Room) => r.poly.map(([x, z], i) => `${i ? 'L' : 'M'}${X(x)} ${Y(z)}`).join('') + 'Z';

function wallRect(w: Wall | Opening, a: number, b: number, t: number): Rect {
  return w.line === 'z' ? [a, w.at - t / 2, b, w.at + t / 2] : [w.at - t / 2, a, w.at + t / 2, b];
}

function WallsPlan({ floor, only }: { floor: FloorId; only?: Wall['kind'] }) {
  const out: JSX.Element[] = [];
  WALLS.filter((w) => w.floor === floor && (!only || w.kind === only)).forEach((w, i) => {
    const t = wallThickness(w);
    const ext = w.kind === 'ext' ? t / 2 : 0;
    let cur = w.from - ext;
    const segs: [number, number][] = [];
    for (const o of openingsOnWall(w)) {
      if (o.from > cur) segs.push([cur, o.from]);
      cur = o.to;
    }
    if (cur < w.to + ext) segs.push([cur, w.to + ext]);
    segs.forEach(([a, b], j) => (
      out.push(<path key={`${i}-${j}`} d={rectPath(wallRect(w, a, b, t))} fill={w.kind === 'parapet' ? 'var(--parapet)' : INK} />)
    ));
  });
  return <g>{out}</g>;
}

function OpeningSymbol({ o }: { o: Opening }) {
  const wall = WALLS.find((w) => w.floor === o.floor && w.line === o.line && Math.abs(w.at - o.at) < 1e-6 && o.from >= w.from - 1e-6 && o.to <= w.to + 1e-6);
  const t = wall ? wallThickness(wall) : 0.12;
  const sw = 0.03;
  if (o.kind === 'pass') {
    const [x0, z0, x1, z1] = wallRect(o, o.from, o.to, t);
    return o.line === 'z'
      ? <g stroke={LINE} strokeWidth={0.02} strokeDasharray="0.12 0.08"><line x1={X(x0)} y1={Y(z0)} x2={X(x1)} y2={Y(z0)} /><line x1={X(x0)} y1={Y(z1)} x2={X(x1)} y2={Y(z1)} /></g>
      : <g stroke={LINE} strokeWidth={0.02} strokeDasharray="0.12 0.08"><line x1={X(x0)} y1={Y(z0)} x2={X(x0)} y2={Y(z1)} /><line x1={X(x1)} y1={Y(z0)} x2={X(x1)} y2={Y(z1)} /></g>;
  }
  if (o.kind === 'window' || o.kind === 'slider' || o.kind === 'entry') {
    const r = wallRect(o, o.from, o.to, t);
    const mid = (o.from + o.to) / 2;
    const lines: Rect[] = o.kind === 'window'
      ? [wallRect(o, o.from, o.to, 0)]
      : [wallRect(o, o.from, mid + 0.1, 0), wallRect(o, mid - 0.1, o.to, 0)];
    const off = o.kind === 'window' ? [0] : [-t / 5, t / 5];
    return (
      <g>
        <path d={rectPath(r)} fill="var(--paper)" stroke={INK} strokeWidth={sw} />
        {lines.map((l, i) => {
          const d = off[i] ?? 0;
          const [x0, z0, x1, z1] = l;
          return o.line === 'z'
            ? <line key={i} x1={X(x0)} y1={Y(z0 + d)} x2={X(x1)} y2={Y(z1 + d)} stroke={INK} strokeWidth={0.045} />
            : <line key={i} x1={X(x0 + d)} y1={Y(z0)} x2={X(x1 + d)} y2={Y(z1)} stroke={INK} strokeWidth={0.045} />;
        })}
      </g>
    );
  }
  // Puerta: hoja + arco de giro.
  const w = o.to - o.from;
  const s = o.swing ?? 1;
  if (o.line === 'x') {
    const hx = o.at, hz = o.from;
    const ex = hx + s * w;
    return (
      <g fill="none" stroke={INK} strokeWidth={0.025}>
        <line x1={X(hx)} y1={Y(hz)} x2={X(ex)} y2={Y(hz)} strokeWidth={0.05} />
        <path d={`M${X(ex)} ${Y(hz)} A${w} ${w} 0 0 ${s > 0 ? 0 : 1} ${X(hx)} ${Y(o.to)}`} strokeDasharray="0.08 0.06" />
      </g>
    );
  }
  const hx = o.from, hz = o.at;
  const ez = hz + s * w;
  return (
    <g fill="none" stroke={INK} strokeWidth={0.025}>
      <line x1={X(hx)} y1={Y(hz)} x2={X(hx)} y2={Y(ez)} strokeWidth={0.05} />
      <path d={`M${X(hx)} ${Y(ez)} A${w} ${w} 0 0 ${s > 0 ? 1 : 0} ${X(o.to)} ${Y(hz)}`} strokeDasharray="0.08 0.06" />
    </g>
  );
}

function FurniturePlan({ f }: { f: Furniture }) {
  const [type, x, z, w, d, side] = f;
  const r: Rect = [x, z, x + w, z + d];
  const p = { fill: 'var(--furn)', stroke: 'var(--furn-line)', strokeWidth: 0.025 };
  const cx = x + w / 2, cz = z + d / 2;
  const back = (t: number): Rect => (side === 'x0' ? [x, z, x + t, z + d] : side === 'x1' ? [x + w - t, z, x + w, z + d] : side === 'z0' ? [x, z, x + w, z + t] : [x, z + d - t, x + w, z + d]);
  switch (type) {
    case 'bed': {
      const pz = side === 'z1' ? z + d - 0.5 : z + 0.12;
      return (
        <g {...p}>
          <path d={rectPath(r)} />
          <path d={rectPath(back(0.08))} fill="var(--furn-line)" />
          <path d={rectPath([x + 0.12, pz, cx - 0.06, pz + 0.36])} />
          <path d={rectPath([cx + 0.06, pz, x + w - 0.12, pz + 0.36])} />
          <path d={rectPath(side === 'z1' ? [x, z, x + w, z + d * 0.32] : [x, z + d * 0.68, x + w, z + d])} fill="var(--throw)" />
        </g>
      );
    }
    case 'sofa':
    case 'armchair':
      return <g {...p}><path d={rectPath(r)} /><path d={rectPath(back(0.2))} fill="var(--furn-2)" /></g>;
    case 'table': {
      const alongX = w >= d;
      const n = Math.max(1, Math.floor((alongX ? w : d) / 0.62));
      const chairs: Rect[] = [];
      for (let i = 0; i < n; i++) {
        const t = (i + 0.5) / n;
        if (alongX) { const c = x + w * t; chairs.push([c - 0.2, z - 0.45, c + 0.2, z - 0.08], [c - 0.2, z + d + 0.08, c + 0.2, z + d + 0.45]); }
        else { const c = z + d * t; chairs.push([x - 0.45, c - 0.2, x - 0.08, c + 0.2], [x + w + 0.08, c - 0.2, x + w + 0.45, c + 0.2]); }
      }
      return <g {...p}>{chairs.map((c, i) => <path key={i} d={rectPath(c)} />)}<path d={rectPath(r)} /></g>;
    }
    case 'wc':
      return <g {...p}><path d={rectPath(r)} /><ellipse cx={X(cx)} cy={Y(cz)} rx={w * 0.32} ry={d * 0.32} /></g>;
    case 'vanity':
      return <g {...p}><path d={rectPath(r)} /><ellipse cx={X(cx)} cy={Y(cz)} rx={Math.min(w, d) * 0.3} ry={Math.min(w, d) * 0.3} /></g>;
    case 'shower':
      return <g {...p}><path d={rectPath(r)} /><path d={`M${X(x)} ${Y(z)}L${X(x + w)} ${Y(z + d)}M${X(x + w)} ${Y(z)}L${X(x)} ${Y(z + d)}`} /></g>;
    case 'tub':
      return <g {...p}><path d={rectPath(r)} /><rect x={X(x + 0.08)} y={Y(z + d - 0.08)} width={w - 0.16} height={d - 0.16} rx={0.25} /></g>;
    case 'wardrobe':
    case 'shelves':
      return <g {...p}><path d={rectPath(r)} /><path d={`M${X(x)} ${Y(z)}L${X(x + w)} ${Y(z + d)}`} /></g>;
    case 'plant':
      return <circle cx={X(cx)} cy={Y(cz)} r={Math.min(w, d) / 2} fill="var(--green)" stroke="var(--green-line)" strokeWidth={0.025} />;
    case 'planter':
      return <g><path d={rectPath(r)} fill="var(--green)" stroke="var(--green-line)" strokeWidth={0.025} /></g>;
    case 'pergola': {
      const n = Math.floor(d / 0.35);
      return (
        <g stroke="var(--terra-line)" strokeWidth={0.03} fill="none" strokeDasharray="0.15 0.1">
          <path d={rectPath(r)} />
          {Array.from({ length: n }, (_, i) => <line key={i} x1={X(x)} x2={X(x + w)} y1={Y(z + 0.19 + i * 0.35)} y2={Y(z + 0.19 + i * 0.35)} />)}
        </g>
      );
    }
    case 'bikes': {
      const n = Math.floor(w / 0.55);
      return <g {...p}>{Array.from({ length: n }, (_, i) => <path key={i} d={rectPath([x + i * 0.55 + 0.18, z, x + i * 0.55 + 0.28, z + d])} />)}</g>;
    }
    case 'desk':
      return <g {...p}><path d={rectPath(r)} /><path d={rectPath([cx - 0.2, z - 0.45, cx + 0.2, z - 0.08])} /></g>;
    case 'counter':
    case 'island':
      return <g {...p}><path d={rectPath(r)} fill="var(--furn-2)" /></g>;
    default:
      return <path d={rectPath(r)} {...p} />;
  }
}

function StairPlan() {
  const [ax0, az0, ax1, az1] = CORE.stairA;
  const [bx0, , bx1] = CORE.stairB;
  const n = 9;
  const t = (az1 - az0) / n;
  const lines: JSX.Element[] = [];
  for (let i = 1; i < n; i++) {
    lines.push(<line key={`a${i}`} x1={X(ax0)} x2={X(ax1)} y1={Y(az0 + i * t)} y2={Y(az0 + i * t)} />);
    lines.push(<line key={`b${i}`} x1={X(bx0)} x2={X(bx1)} y1={Y(az0 + i * t)} y2={Y(az0 + i * t)} />);
  }
  const [lx0, lz0, lx1, lz1] = CORE.landing;
  const [fx0, fz0, fx1, fz1] = CORE.lift;
  const ma = (ax0 + ax1) / 2, mb = (bx0 + bx1) / 2;
  return (
    <g stroke="var(--plan-line)" strokeWidth={0.022} fill="none">
      <path d={rectPath([ax0, az0, bx1, az1])} />
      <path d={rectPath([lx0, lz0, lx1, lz1])} />
      {lines}
      <line x1={X(ax1)} x2={X(ax1)} y1={Y(az0)} y2={Y(az1)} strokeWidth={0.05} stroke={INK} />
      <path d={`M${X(ma)} ${Y(az0 + 0.3)}V${Y(lz0 + 0.8)}H${X(mb)}V${Y(az0 + 0.5)}`} stroke="var(--terra)" strokeWidth={0.04} markerEnd="url(#arrow)" />
      <path d={rectPath([fx0, fz0, fx1, fz1])} stroke={INK} strokeWidth={0.04} />
      <path d={`M${X(fx0)} ${Y(fz0)}L${X(fx1)} ${Y(fz1)}M${X(fx1)} ${Y(fz0)}L${X(fx0)} ${Y(fz1)}`} />
    </g>
  );
}

function ScaleNorth({ ppm }: { ppm: number }) {
  const fs = Math.max(0.3, 10 / ppm);
  const x0 = -1.5, y = Y(14.05);
  return (
    <g fontFamily="var(--sans)" fontSize={fs} fill={INK}>
      {[0, 1, 2, 3, 4].map((i) => (
        <rect key={i} x={x0 + i} y={y} width={1} height={0.16} fill={i % 2 ? 'var(--paper)' : INK} stroke={INK} strokeWidth={0.02} />
      ))}
      <text x={x0} y={y - 0.14}>0</text>
      <text x={x0 + 5} y={y - 0.14} textAnchor="middle">5 m</text>
      <g transform={`translate(${X(16.6)} ${Y(13.85)})`}>
        <circle r={0.55} fill="none" stroke={INK} strokeWidth={0.03} />
        <path d="M0 0.48 L0.22 -0.36 L0 -0.2 L-0.22 -0.36 Z" fill={INK} />
        <text y={0.48 + fs + 0.08} textAnchor="middle" fontWeight={600}>N</text>
      </g>
    </g>
  );
}

function Dimensions({ floor, ppm }: { floor: FloorId; ppm: number }) {
  const fs = Math.max(0.28, 10 / ppm);
  const [, , ox1] = floorById(floor).outline;
  const zDim = floor === 'pb' ? -4.6 : -2.4;
  const tick = (x: number, y: number) => <path d={`M${x - 0.14} ${y + 0.14}L${x + 0.14} ${y - 0.14}`} strokeWidth={0.04} />;
  return (
    <g stroke="var(--plan-line)" strokeWidth={0.02} fontFamily="var(--sans)" fontSize={fs} fill="var(--muted)">
      <line x1={X(0)} x2={X(16)} y1={Y(zDim)} y2={Y(zDim)} />
      {tick(X(0), Y(zDim))}{tick(X(16), Y(zDim))}
      {ox1 < 16 && tick(X(ox1), Y(zDim))}
      <text x={X(8)} y={Y(zDim) - 0.14} textAnchor="middle" stroke="none">16,00</text>
      <line x1={X(17.25)} x2={X(17.25)} y1={Y(0)} y2={Y(12)} />
      {tick(X(17.25), Y(0))}{tick(X(17.25), Y(12))}
      <text x={X(17.25) + 0.2} y={Y(6)} stroke="none" transform={`rotate(-90 ${X(17.25) + 0.2} ${Y(6)})`} textAnchor="middle" dy={fs}>12,00</text>
    </g>
  );
}

function RoomShape({ room, ppm, code }: { room: Room; ppm: number; code: number }) {
  const selected = useStore((s) => s.room === room.id);
  const hovered = useStore((s) => s.hoverRoom === room.id);
  const setRoom = useStore((s) => s.setRoom);
  const setHover = useStore((s) => s.setHoverRoom);
  const [x0, z0, x1, z1] = polyBounds(room.poly);
  const [cx, cz] = polyCentroid(room.poly);
  const area = roomArea(room);
  const fs = Math.max(0.3, 11 / ppm);
  const fsA = fs * 0.86;
  const w = x1 - x0, h = z1 - z0;
  const fitsName = room.name.length * fs * 0.54 < w - 0.35 && fs * 2.4 < h;
  const vertical = !fitsName && room.name.length * fs * 0.54 < h - 0.4 && fs * 2.4 < w;
  const onKey = (e: KeyboardEvent) => {
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setRoom(room.id); }
  };
  const label = `${room.name}, ${fmt(area)} metros cuadrados`;
  return (
    <g
      className={`room${selected ? ' is-sel' : ''}${hovered ? ' is-hover' : ''}`}
      role="button"
      tabIndex={0}
      aria-pressed={selected}
      aria-label={label}
      onClick={() => setRoom(room.id)}
      onKeyDown={onKey}
      onPointerEnter={() => setHover(room.id)}
      onPointerLeave={() => setHover(null)}
      onFocus={() => setHover(room.id)}
      onBlur={() => setHover(null)}
    >
      <title>{label}</title>
      <path d={poly(room)} className={`room-fill k-${room.kind}`} />
      {(FURNITURE[room.id] || []).map((f, i) => <FurniturePlan key={i} f={f} />)}
      <path d={poly(room)} className="room-ring" />
      <g className="room-label" fontFamily="var(--sans)" textAnchor="middle" pointerEvents="none">
        {fitsName || vertical ? (
          <g transform={vertical ? `rotate(-90 ${X(cx)} ${Y(cz)})` : undefined}>
            <rect x={X(cx) - room.name.length * fs * 0.29 - 0.12} y={Y(cz) - fs * 1.15} width={room.name.length * fs * 0.58 + 0.24} height={fs * 2.25} rx={0.08} className="label-bg" />
            <text x={X(cx)} y={Y(cz) - fs * 0.15} fontSize={fs} fontWeight={600}>{room.name}</text>
            <text x={X(cx)} y={Y(cz) + fsA * 0.98} fontSize={fsA} className="area">{fmt(area)} m²</text>
          </g>
        ) : (
          <g>
            <circle cx={X(cx)} cy={Y(cz)} r={fs * 0.85} className="badge" />
            <text x={X(cx)} y={Y(cz) + fs * 0.36} fontSize={fs} fontWeight={600} className="badge-t">{code}</text>
          </g>
        )}
      </g>
    </g>
  );
}

function FloorPlan({ floor, ppm }: { floor: FloorId; ppm: number }) {
  const rooms = roomsOf(floor);
  return (
    <g>
      {floor !== 'pb' && rooms.filter((r) => r.kind === 'ext' && (polyBounds(r.poly)[1] < 0 || polyBounds(r.poly)[3] > 12)).map((r) => {
        const [x0, z0, x1, z1] = polyBounds(r.poly);
        const outer = z0 < 0 ? z0 : z1;
        return <path key={r.id + 'rail'} d={`M${X(x0)} ${Y(z0 < 0 ? 0 : 12)}V${Y(outer)}H${X(x1)}V${Y(z0 < 0 ? 0 : 12)}`} fill="none" stroke={INK} strokeWidth={0.045} />;
      })}
      {rooms.map((r, i) => <RoomShape key={r.id} room={r} ppm={ppm} code={i + 1} />)}
      <g pointerEvents="none"><StairPlan /></g>
      <WallsPlan floor={floor} />
      {OPENINGS.filter((o) => o.floor === floor).map((o) => <OpeningSymbol key={o.id} o={o} />)}
      {floor !== 'pb' && Array.from({ length: 11 }, (_, i) => 0.18 + i * 0.415).map((x) => (
        <rect key={x} x={X(x)} y={Y(-0.26)} width={0.14} height={0.32} fill="var(--terra)" />
      ))}
      <Dimensions floor={floor} ppm={ppm} />
    </g>
  );
}

function RoofPlan({ ppm }: { ppm: number }) {
  const setRoom = useStore((s) => s.setRoom);
  const terrace = roomsOf('p2').find((r) => r.id === 'p2-terraza')!;
  const fs = Math.max(0.3, 11 / ppm);
  return (
    <g fontFamily="var(--sans)">
      <path d={rectPath([0, -1.5, 12, 0])} fill="var(--k-ext)" stroke={INK} strokeWidth={0.04} />
      <path d={rectPath([-0.125, -0.125, 12.125, 12.125])} fill="url(#gravel)" stroke={INK} strokeWidth={0.06} />
      <path d={rectPath([0.075, 0.075, 11.925, 11.925])} fill="none" stroke={INK} strokeWidth={0.03} />
      <path d={rectPath([0.1, 4.4, 4.5, 11.9])} fill="url(#hatch)" stroke={INK} strokeWidth={0.05} />
      <path d={rectPath([7, 8.6, 8.1, 9.3])} fill="var(--furn)" stroke={INK} strokeWidth={0.025} />
      <path d={rectPath([8.5, 8.6, 9.6, 9.3])} fill="var(--furn)" stroke={INK} strokeWidth={0.025} />
      <g className="room" role="button" tabIndex={0} aria-label="Terraza privada del piso 2"
        onClick={() => setRoom(terrace.id)} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setRoom(terrace.id); } }}>
        <path d={poly(terrace)} className="room-fill k-ext" />
        {(FURNITURE[terrace.id] || []).map((f, i) => <FurniturePlan key={i} f={f} />)}
        <path d={poly(terrace)} className="room-ring" />
      </g>
      <WallsPlan floor="p2" only="parapet" />
      {Array.from({ length: 11 }, (_, i) => 0.18 + i * 0.415).map((x) => (
        <rect key={x} x={X(x)} y={Y(-0.26)} width={0.14} height={0.32} fill="var(--terra)" />
      ))}
      <g fontSize={fs} textAnchor="middle" fill={INK} pointerEvents="none">
        <text x={X(7.6)} y={Y(4.2)} fontWeight={600}>Cubierta plana</text>
        <text x={X(7.6)} y={Y(4.2) + fs * 1.2} fontSize={fs * 0.86} fill="var(--muted)">NPT {fmtLevel(BUILDING.roofElev)} · parapeto 0,90</text>
        <text x={X(2.3)} y={Y(8.2)} fontSize={fs * 0.86} fontWeight={600} transform={`rotate(-90 ${X(2.3)} ${Y(8.2)})`}>Volumen técnico</text>
        <text x={X(14)} y={Y(10.3)} fontSize={fs * 0.86} fontWeight={600}>Terraza P2</text>
      </g>
      <Dimensions floor="p2" ppm={ppm} />
    </g>
  );
}

export default function PlanView() {
  const floor = useStore((s) => s.floor);
  const wrap = useRef<HTMLDivElement>(null);
  const [ppm, setPpm] = useState(24);
  useEffect(() => {
    const el = wrap.current;
    if (!el) return;
    const ro = new ResizeObserver(() => {
      const r = el.getBoundingClientRect();
      if (r.width > 0) setPpm(Math.min(r.width / VW, r.height / VH));
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const title = floor === 'all' ? 'Cubierta' : floorById(floor).name;
  const level = floor === 'all' ? BUILDING.roofElev : floorById(floor).elev;
  return (
    <div className="plan-wrap" ref={wrap}>
      <svg
        viewBox={`${VX0} 0 ${VW} ${VH}`}
        className="plan-svg"
        role="group"
        aria-label={`Plano de ${title}, nivel ${fmtLevel(level)}`}
        preserveAspectRatio="xMidYMid meet"
      >
        <defs>
          <pattern id="grid" width={1} height={1} patternUnits="userSpaceOnUse">
            <path d="M1 0H0V1" fill="none" stroke="var(--grid)" strokeWidth={0.012} />
          </pattern>
          <pattern id="hatch" width={0.35} height={0.35} patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
            <line x1={0} y1={0} x2={0} y2={0.35} stroke="var(--plan-line)" strokeWidth={0.03} />
          </pattern>
          <pattern id="gravel" width={0.5} height={0.5} patternUnits="userSpaceOnUse">
            <rect width={0.5} height={0.5} fill="var(--roof)" />
            <circle cx={0.12} cy={0.15} r={0.03} fill="var(--plan-line)" opacity={0.5} />
            <circle cx={0.36} cy={0.38} r={0.025} fill="var(--plan-line)" opacity={0.5} />
          </pattern>
          <marker id="arrow" viewBox="0 0 10 10" refX={6} refY={5} markerWidth={5} markerHeight={5} orient="auto">
            <path d="M0 0L10 5L0 10Z" fill="var(--terra)" />
          </marker>
        </defs>
        <rect x={VX0} y={0} width={VW} height={VH} fill="url(#grid)" />
        <line x1={X(-1.6)} x2={X(17.6)} y1={Y(floor === 'pb' ? -4 : -0.001)} y2={Y(floor === 'pb' ? -4 : -0.001)} stroke="var(--plan-line)" strokeWidth={0.02} strokeDasharray="0.4 0.15 0.08 0.15" />
        {floor === 'all' ? <RoofPlan ppm={ppm} /> : <FloorPlan floor={floor} ppm={ppm} />}
        <ScaleNorth ppm={ppm} />
      </svg>
    </div>
  );
}
