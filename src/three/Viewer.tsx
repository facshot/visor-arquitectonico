import { Component, ReactNode, useEffect, useLayoutEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { ContactShadows, OrbitControls, OrthographicCamera, PerspectiveCamera } from '@react-three/drei';
import { Bloom, EffectComposer, ToneMapping } from '@react-three/postprocessing';
import { ToneMappingMode, type BloomEffect } from 'postprocessing';
import Atmosphere from './Atmosphere';
import { lampsOn } from './time';
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib';
import Building, { reducedMotion, topOf } from './Building';
import { LOW_POWER } from './parts';
import { useStore, ViewId } from '../store';
import { GL_OK } from '../webgl';

class GLBoundary extends Component<{ fallback: ReactNode; children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidCatch(e: unknown) { console.warn('[visor] 3D no disponible:', e); }
  render() { return this.state.failed ? this.props.fallback : this.props.children; }
}

const DIRS: Record<ViewId, [number, number, number]> = {
  persp: [0.95, 0.55, 1.25],
  front: [0, 0, 1],
  back: [0, 0, -1],
  left: [-1, 0, 0],
  right: [1, 0, 0],
  top: [0, 1, 0],
};
const CUT_DIR: [number, number, number] = [0.85, 1.25, 1.05];
const FOV = 38;
const EXT = { x: 17, z: 15.6 }; // huella con balcones, m

interface Goal { pos: THREE.Vector3; target: THREE.Vector3; zoom: number }
interface Anim { from: Goal; to: Goal; t: number; dur: number }

function computeGoal(view: ViewId, top: number, sectioned: boolean, w: number, h: number): Goal {
  const target = new THREE.Vector3(0, view === 'top' ? 0 : top * 0.46, 0);
  const dir = new THREE.Vector3(...(view === 'persp' && sectioned ? CUT_DIR : DIRS[view])).normalize();
  const aspect = w / Math.max(h, 1);
  if (view === 'persp') {
    const r = 0.5 * Math.sqrt(EXT.x ** 2 + EXT.z ** 2 + top ** 2);
    const vf = THREE.MathUtils.degToRad(FOV);
    const hf = 2 * Math.atan(Math.tan(vf / 2) * aspect);
    const dist = (r / Math.sin(Math.min(vf, hf) / 2)) * (sectioned ? 0.95 : 1.02);
    return { pos: target.clone().addScaledVector(dir, dist), target, zoom: 1 };
  }
  const [vw, vh] = view === 'front' || view === 'back' ? [EXT.x, top] : view === 'top' ? [EXT.x, EXT.z] : [EXT.z, top];
  const zoom = Math.min(w / (vw * 1.18), h / (vh * 1.22));
  return { pos: target.clone().addScaledVector(dir, 80), target, zoom };
}

function CameraRig() {
  const view = useStore((s) => s.view);
  const floor = useStore((s) => s.floor);
  const cut = useStore((s) => s.cut);
  const exploded = useStore((s) => s.exploded);
  const frame = useStore((s) => s.frame);
  const spin = useStore((s) => s.spin);
  const size = useThree((s) => s.size);
  const persp = useRef<THREE.PerspectiveCamera>(null);
  const ortho = useRef<THREE.OrthographicCamera>(null);
  const controls = useRef<OrbitControlsImpl>(null);
  const isOrtho = view !== 'persp';
  const [ctlKey, setCtlKey] = useState('init');
  const anim = useRef<Anim | null>(null);
  const lastView = useRef<string>('');

  const sectioned = floor !== 'all' && cut;

  useLayoutEffect(() => {
    const cam = isOrtho ? ortho.current : persp.current;
    if (!cam) return;
    const goal = computeGoal(view, topOf(floor, exploded), sectioned, size.width, size.height);
    goalTarget.current.copy(goal.target);
    const key = view;
    const ctl = controls.current;
    const switching = lastView.current !== key;
    const first = lastView.current === '';
    lastView.current = key;
    cam.up.set(0, 1, 0);
    if (view === 'top') cam.up.set(0, 0, -1); // frente abajo, como en el plano
    if (switching || !ctl || reducedMotion()) {
      cam.position.copy(goal.pos);
      if (cam instanceof THREE.OrthographicCamera) { cam.zoom = goal.zoom; cam.updateProjectionMatrix(); }
      cam.lookAt(goal.target);
      anim.current = null;
      if (switching) setCtlKey(key + Math.random());
      else if (ctl) { ctl.target.copy(goal.target); ctl.update(); }
      // Vuelo de entrada: desde lejos y de costado, girando hasta el encuadre 3/4.
      if (first && view === 'persp' && !reducedMotion()) {
        const off = goal.pos.clone().sub(goal.target);
        off.applyAxisAngle(new THREE.Vector3(0, 1, 0), -1.1).multiplyScalar(1.55);
        off.y += 14;
        const pos = goal.target.clone().add(off);
        cam.position.copy(pos);
        cam.lookAt(goal.target);
        anim.current = { from: { pos, target: goal.target.clone().setY(goal.target.y + 3), zoom: 1 }, to: goal, t: 0, dur: 3.2 };
      }
    } else if (anim.current && anim.current.dur > 1) {
      anim.current.to = goal; // el vuelo de entrada sigue, solo se ajusta el destino
    } else {
      const from: Goal = {
        pos: cam.position.clone(),
        target: ctl.target.clone(),
        zoom: cam instanceof THREE.OrthographicCamera ? cam.zoom : 1,
      };
      anim.current = { from, to: goal, t: 0, dur: 0.75 };
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [view, floor, sectioned, exploded, frame, size.width, size.height]);

  // drei puede recrear los controles cuando cambia la cámara por defecto:
  // cada instancia nueva recibe el objetivo vigente y corta la animación al interactuar.
  const goalTarget = useRef(new THREE.Vector3());
  const bound = useRef<OrbitControlsImpl | null>(null);
  const stop = useRef(() => { anim.current = null; });

  const get = useThree((s) => s.get);
  useEffect(() => {
    // Acceso de prueba para la verificación automatizada.
    (window as unknown as { __visor?: unknown }).__visor = { get, controls };
  }, [get]);

  useFrame((_, dt) => {
    const ctl = controls.current;
    if (ctl && bound.current !== ctl) {
      bound.current?.removeEventListener('start', stop.current);
      ctl.addEventListener('start', stop.current);
      bound.current = ctl;
      if (!anim.current) { ctl.target.copy(goalTarget.current); ctl.update(); }
    }
    const a = anim.current;
    const cam = isOrtho ? ortho.current : persp.current;
    if (!a || !ctl || !cam) return;
    a.t = Math.min(1, a.t + Math.min(dt, 0.05) / a.dur);
    const e = a.t < 0.5 ? 4 * a.t ** 3 : 1 - (-2 * a.t + 2) ** 3 / 2;
    cam.position.lerpVectors(a.from.pos, a.to.pos, e);
    ctl.target.lerpVectors(a.from.target, a.to.target, e);
    if (cam instanceof THREE.OrthographicCamera) {
      cam.zoom = THREE.MathUtils.lerp(a.from.zoom, a.to.zoom, e);
      cam.updateProjectionMatrix();
    }
    ctl.update();
    if (a.t >= 1) anim.current = null;
  });

  return (
    <>
      <PerspectiveCamera ref={persp} makeDefault={!isOrtho} fov={FOV} near={0.5} far={400} position={[30, 20, 38]} />
      <OrthographicCamera ref={ortho} makeDefault={isOrtho} near={-100} far={400} position={[0, 10, 80]} zoom={20} />
      <OrbitControls
        key={ctlKey}
        ref={controls}
        makeDefault
        enableDamping
        dampingFactor={0.09}
        minDistance={8}
        maxDistance={110}
        minZoom={6}
        maxZoom={220}
        maxPolarAngle={view === 'persp' ? Math.PI / 2 - 0.04 : Math.PI}
        zoomToCursor={false}
        autoRotate={spin && view === 'persp' && !reducedMotion()}
        autoRotateSpeed={0.55}
      />
    </>
  );
}

/** Bloom: casi apagado de día, realza luminarias y faros de noche. */
function PostFX() {
  const bloom = useRef<BloomEffect>(null);
  useFrame(() => {
    if (bloom.current) bloom.current.intensity = 0.15 + lampsOn() * 1.1;
  });
  return (
    <EffectComposer multisampling={4} enableNormalPass={false}>
      <Bloom ref={bloom as never} mipmapBlur luminanceThreshold={1} luminanceSmoothing={0.25} radius={0.72} intensity={0.15} />
      <ToneMapping mode={ToneMappingMode.ACES_FILMIC} />
    </EffectComposer>
  );
}

function Scene() {
  return (
    <>
      <Atmosphere />
      <Building />
      <ContactShadows position={[0, -0.145, 0]} scale={44} blur={2.4} opacity={0.42} far={6} resolution={LOW_POWER ? 256 : 512} color="#3b2f25" />
      <CameraRig />
      {!LOW_POWER && <PostFX />}
    </>
  );
}

export function GLNotice() {
  return (
    <div className="gl-fallback" role="status">
      <strong>El modelo 3D no está disponible en este navegador.</strong>
      <span>WebGL está desactivado o no es compatible. Podés seguir cambiando de planta y recorrer los ambientes en el plano.</span>
    </div>
  );
}

export default function Viewer() {
  if (!GL_OK) return <GLNotice />;
  return (
    <GLBoundary fallback={<GLNotice />}>
      <Canvas
        shadows
        dpr={LOW_POWER ? [1, 1.5] : [1, 2]}
        gl={{ antialias: true, powerPreference: 'high-performance' }}
        onPointerMissed={() => { document.body.style.cursor = ''; }}
        aria-label="Modelo 3D de Residencias Álamo"
      >
        <Scene />
      </Canvas>
    </GLBoundary>
  );
}
