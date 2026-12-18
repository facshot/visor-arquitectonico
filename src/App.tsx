import { lazy, Suspense, useEffect, useState } from 'react';
import {
  BUILDING, FLOORS, FloorId, KIND_LABEL, UNITS, floorById, floorTotals, fmt, fmtLevel,
  polyBounds, roomArea, roomById, roomsOf,
} from './data/building';
import { FloorSel, TodId, useStore, ViewId } from './store';
import PlanView from './plan/PlanView';
import { GL_OK } from './webgl';

const Viewer = lazy(() => import('./three/Viewer'));

const VIEWS: { id: ViewId; label: string; short: string }[] = [
  { id: 'persp', label: 'Perspectiva', short: '3/4' },
  { id: 'front', label: 'Frente', short: 'Frente' },
  { id: 'back', label: 'Contrafrente', short: 'Contraf.' },
  { id: 'left', label: 'Lateral izquierdo', short: 'Lat. izq.' },
  { id: 'right', label: 'Lateral derecho', short: 'Lat. der.' },
  { id: 'top', label: 'Vista desde arriba', short: 'Arriba' },
];
const FLOOR_OPTS: { id: FloorSel; label: string }[] = [
  { id: 'all', label: 'Edificio completo' },
  { id: 'pb', label: 'Planta baja' },
  { id: 'p1', label: 'Piso 1' },
  { id: 'p2', label: 'Piso 2' },
];

function useNarrow() {
  const q = '(max-width: 899px)';
  const [narrow, set] = useState(() => window.matchMedia(q).matches);
  useEffect(() => {
    const m = window.matchMedia(q);
    const on = () => set(m.matches);
    m.addEventListener('change', on);
    return () => m.removeEventListener('change', on);
  }, []);
  return narrow;
}

function FloorPicker() {
  const floor = useStore((s) => s.floor);
  const setFloor = useStore((s) => s.setFloor);
  return (
    <div className="seg seg-floor" role="radiogroup" aria-label="Planta">
      {FLOOR_OPTS.map((o) => (
        <button key={o.id} role="radio" aria-checked={floor === o.id} className={floor === o.id ? 'on' : ''} onClick={() => setFloor(o.id)}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

function ViewBar() {
  const view = useStore((s) => s.view);
  const setView = useStore((s) => s.setView);
  return (
    <div className="seg seg-view" role="radiogroup" aria-label="Vista de cámara">
      {VIEWS.map((v) => (
        <button key={v.id} role="radio" aria-checked={view === v.id} aria-label={v.label} title={v.label}
          className={view === v.id ? 'on' : ''} onClick={() => setView(v.id)}>
          {v.short}
        </button>
      ))}
    </div>
  );
}

const TODS: { id: TodId; label: string; icon: JSX.Element }[] = [
  { id: 'dia', label: 'Día', icon: <svg viewBox="0 0 20 20" width="15" height="15" aria-hidden="true"><circle cx="10" cy="10" r="3.6" fill="currentColor" /><path d="M10 1.5v2.5M10 16v2.5M1.5 10H4M16 10h2.5M4 4l1.8 1.8M14.2 14.2 16 16M4 16l1.8-1.8M14.2 5.8 16 4" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" /></svg> },
  { id: 'tarde', label: 'Atardecer', icon: <svg viewBox="0 0 20 20" width="15" height="15" aria-hidden="true"><path d="M5 14a5 5 0 0 1 10 0" fill="currentColor" /><path d="M1.5 14h17M1.5 17.5h17M10 3.5V6M3.6 7.6l1.7 1.7M16.4 7.6l-1.7 1.7" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" /></svg> },
  { id: 'noche', label: 'Noche', icon: <svg viewBox="0 0 20 20" width="15" height="15" aria-hidden="true"><path d="M15.5 12.6A6.5 6.5 0 0 1 7.4 4.5a6.5 6.5 0 1 0 8.1 8.1Z" fill="currentColor" /></svg> },
];

function AmbienceBar() {
  const tod = useStore((s) => s.tod);
  const setTod = useStore((s) => s.setTod);
  const life = useStore((s) => s.life);
  const setLife = useStore((s) => s.setLife);
  const spin = useStore((s) => s.spin);
  const setSpin = useStore((s) => s.setSpin);
  const view = useStore((s) => s.view);
  return (
    <div className="viewer-amb">
      <div className="seg seg-tod" role="radiogroup" aria-label="Hora del día">
        {TODS.map((t) => (
          <button key={t.id} role="radio" aria-label={t.label} title={t.label} aria-checked={tod === t.id} className={tod === t.id ? 'on' : ''} onClick={() => setTod(t.id)}>
            {t.icon}<span>{t.label}</span>
          </button>
        ))}
      </div>
      <button className={`chip${life ? ' on' : ''}`} aria-pressed={life} onClick={() => setLife(!life)}>Gente y autos</button>
      {view === 'persp' && (
        <button className={`chip${spin ? ' on' : ''}`} aria-pressed={spin} onClick={() => setSpin(!spin)}>Girar</button>
      )}
    </div>
  );
}

function ViewerTools() {
  const floor = useStore((s) => s.floor);
  const cut = useStore((s) => s.cut);
  const setCut = useStore((s) => s.setCut);
  const exploded = useStore((s) => s.exploded);
  const setExploded = useStore((s) => s.setExploded);
  const reframe = useStore((s) => s.reframe);
  return (
    <div className="tools">
      {floor === 'all' ? (
        <button className={`chip${exploded ? ' on' : ''}`} aria-pressed={exploded} onClick={() => setExploded(!exploded)}>
          Explotar niveles
        </button>
      ) : (
        <button className={`chip${cut ? ' on' : ''}`} aria-pressed={cut} onClick={() => setCut(!cut)}>
          Corte a 1,20 m
        </button>
      )}
      <button className="chip" onClick={reframe} aria-label="Reencuadrar el modelo">
        <svg viewBox="0 0 20 20" width="16" height="16" aria-hidden="true"><path d="M2 7V2h5M13 2h5v5M18 13v5h-5M7 18H2v-5" fill="none" stroke="currentColor" strokeWidth="1.8" /></svg>
        Reencuadrar
      </button>
    </div>
  );
}

function ViewerPanel() {
  const floor = useStore((s) => s.floor);
  const room = useStore((s) => s.room);
  const tod = useStore((s) => s.tod);
  const r = room ? roomById(room) : undefined;
  const f = floor === 'all' ? null : floorById(floor);
  return (
    <section className="viewer" aria-label="Visor 3D" data-tod={tod}>
      <div className="viewer-canvas">
        <Suspense fallback={<div className="loading">Cargando modelo…</div>}>
          <Viewer />
        </Suspense>
      </div>
      {GL_OK && (
        <div className="viewer-top">
          <ViewBar />
          <ViewerTools />
        </div>
      )}
      <div className="viewer-tag" aria-live="polite">
        <span className="tag-level">{f ? f.name : 'Edificio completo'}</span>
        <span className="tag-meta">{f ? `NPT ${fmtLevel(f.elev)}` : `PB + 2 pisos · ${fmt(BUILDING.roofElev, 2)} m a cubierta`}</span>
        {r && <span className="tag-room">{r.name} · {fmt(roomArea(r))} m²</span>}
      </div>
      {GL_OK && <AmbienceBar />}
      {GL_OK && <p className="viewer-hint">Arrastrá para girar · rueda o pellizco para acercar · tocá {floor === 'all' ? 'un piso' : 'un ambiente'}</p>}
    </section>
  );
}

function RoomCard() {
  const floor = useStore((s) => s.floor);
  const room = useStore((s) => s.room);
  const setRoom = useStore((s) => s.setRoom);
  const r = room ? roomById(room) : undefined;
  if (floor === 'all') {
    const covered = FLOORS.reduce((s, f) => s + floorTotals(f.id).covered, 0);
    const open = FLOORS.reduce((s, f) => s + floorTotals(f.id).open, 0);
    return (
      <div className="card">
        <h2>Ficha técnica</h2>
        <dl className="facts">
          <div><dt>Niveles</dt><dd>PB + 2 pisos + cubierta</dd></div>
          <div><dt>Unidades</dt><dd>3 departamentos</dd></div>
          <div><dt>Altura a cubierta</dt><dd>{fmt(BUILDING.roofElev, 2)} m</dd></div>
          <div><dt>Terreno de la huella</dt><dd>16,00 × 12,00 m</dd></div>
          <div><dt>Sup. cubierta</dt><dd>{fmt(covered)} m²</dd></div>
          <div><dt>Sup. exterior</dt><dd>{fmt(open)} m²</dd></div>
          <div><dt>Estructura</dt><dd>Hormigón armado, losas de 30 cm</dd></div>
          <div><dt>Fachada</dt><dd>Hormigón cálido, lamas de terracota, aberturas oscuras</dd></div>
        </dl>
        <p className="note">Elegí una planta para ver sus ambientes. Medidas y superficies ilustrativas.</p>
      </div>
    );
  }
  const f = floorById(floor);
  const t = floorTotals(floor);
  if (!r) {
    return (
      <div className="card">
        <h2>{f.name}</h2>
        <dl className="facts">
          <div><dt>Nivel de piso</dt><dd>NPT {fmtLevel(f.elev)}</dd></div>
          <div><dt>Altura libre</dt><dd>{fmt(f.h - BUILDING.slab, 2)} m</dd></div>
          <div><dt>Sup. cubierta</dt><dd>{fmt(t.covered)} m²</dd></div>
          <div><dt>Sup. exterior</dt><dd>{fmt(t.open)} m²</dd></div>
        </dl>
        <p className="note">Tocá un ambiente en el plano, en la lista o en el modelo.</p>
      </div>
    );
  }
  const [x0, z0, x1, z1] = polyBounds(r.poly);
  return (
    <div className="card card-sel">
      <div className="card-head">
        <h2>{r.name}</h2>
        <button className="link" onClick={() => setRoom(null)}>Quitar selección</button>
      </div>
      <p className="area-big">{fmt(roomArea(r))} m²</p>
      <dl className="facts">
        <div><dt>Unidad</dt><dd>{r.unit ? UNITS[r.unit] : 'Espacio común'}</dd></div>
        <div><dt>Tipo</dt><dd>{KIND_LABEL[r.kind]}</dd></div>
        <div><dt>Medidas</dt><dd>{fmt(x1 - x0, 2)} × {fmt(z1 - z0, 2)} m</dd></div>
        <div><dt>Nivel</dt><dd>{f.name} · NPT {fmtLevel(f.elev)}</dd></div>
        <div><dt>Altura libre</dt><dd>{r.kind === 'ext' || r.kind === 'patio' ? 'Exterior' : `${fmt(f.h - BUILDING.slab, 2)} m`}</dd></div>
      </dl>
    </div>
  );
}

function RoomList({ floor }: { floor: FloorId }) {
  const room = useStore((s) => s.room);
  const setRoom = useStore((s) => s.setRoom);
  const setHover = useStore((s) => s.setHoverRoom);
  return (
    <ol className="rooms" aria-label={`Ambientes de ${floorById(floor).name}`}>
      {roomsOf(floor).map((r, i) => (
        <li key={r.id}>
          <button className={room === r.id ? 'on' : ''} aria-pressed={room === r.id} onClick={() => setRoom(r.id)}
            onPointerEnter={() => setHover(r.id)} onPointerLeave={() => setHover(null)}>
            <span className="n">{i + 1}</span>
            <span className="nm">{r.name}{r.unit && <small>{r.unit}</small>}</span>
            <span className="a">{fmt(roomArea(r))} m²</span>
          </button>
        </li>
      ))}
    </ol>
  );
}

function PlanPanel() {
  const floor = useStore((s) => s.floor);
  const title = floor === 'all' ? 'Cubierta' : floorById(floor).name;
  const level = floor === 'all' ? BUILDING.roofElev : floorById(floor).elev;
  return (
    <section className="plan" aria-label="Plano 2D">
      <header className="plan-head">
        <h2>{title}</h2>
        <span>Planta · NPT {fmtLevel(level)} · esc. gráfica</span>
      </header>
      <PlanView />
      <RoomCard />
      {floor !== 'all' && <RoomList floor={floor} />}
    </section>
  );
}

export default function App() {
  const narrow = useNarrow();
  const tab = useStore((s) => s.tab);
  const setTab = useStore((s) => s.setTab);
  return (
    <div className="app" data-tab={tab}>
      <header className="top">
        <div className="brand">
          <h1>{BUILDING.name}</h1>
          <span className="sub">Visor arquitectónico · Demo</span>
        </div>
        <span className="sig">Fa<b>Tech</b></span>
      </header>
      <nav className="bar" aria-label="Plantas">
        <FloorPicker />
        {narrow && (
          <div className="tabs" role="tablist" aria-label="Vista">
            <button role="tab" aria-selected={tab === '3d'} className={tab === '3d' ? 'on' : ''} onClick={() => setTab('3d')}>3D</button>
            <button role="tab" aria-selected={tab === 'plan'} className={tab === 'plan' ? 'on' : ''} onClick={() => setTab('plan')}>Plano</button>
          </div>
        )}
      </nav>
      <main className={`main${narrow ? ' narrow' : ''}`}>
        <ViewerPanel />
        <PlanPanel />
      </main>
    </div>
  );
}
