import { useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame, useThree } from '@react-three/fiber';
import { useStore } from '../store';
import { M } from './materials';
import { LOW_POWER } from './parts';
import { reducedMotion } from './Building';
import { TOD, TOD_VALUE, color3, key3, lampsOn, nightness, vec3k } from './time';

const noRay = () => null;

const SKY_VERT = /* glsl */ `
varying vec3 vDir;
void main() {
  vDir = (modelMatrix * vec4(position, 1.0)).xyz;
  gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4(position, 1.0);
}`;

const SKY_FRAG = /* glsl */ `
uniform vec3 top;
uniform vec3 horizon;
uniform vec3 bottom;
uniform vec3 sunDir;
uniform vec3 sunColor;
uniform float sunStrength;
varying vec3 vDir;
void main() {
  vec3 d = normalize(vDir);
  float h = d.y;
  vec3 col = h > 0.0 ? mix(horizon, top, pow(h, 0.5)) : mix(horizon, bottom, pow(min(-h * 5.0, 1.0), 0.6));
  float s = max(dot(d, normalize(sunDir)), 0.0);
  col += sunColor * (pow(s, 6.0) * 0.4 + pow(s, 900.0) * 3.0) * sunStrength;
  gl_FragColor = vec4(col, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

/** Cielo degradado con resplandor solar; no usa texturas ni red. */
function SkyDome() {
  const mat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        uniforms: {
          top: { value: new THREE.Color() },
          horizon: { value: new THREE.Color() },
          bottom: { value: new THREE.Color() },
          sunDir: { value: new THREE.Vector3(0, 1, 0) },
          sunColor: { value: new THREE.Color() },
          sunStrength: { value: 1 },
        },
        vertexShader: SKY_VERT,
        fragmentShader: SKY_FRAG,
        side: THREE.BackSide,
        depthWrite: false,
        fog: false,
      }),
    [],
  );
  useFrame(() => {
    const u = mat.uniforms;
    color3(u.top.value, '#9dbcd6', '#56638f', '#060a18');
    color3(u.horizon.value, '#f6f0e6', '#f2a571', '#1d2540');
    color3(u.bottom.value, '#e9e2d6', '#a88672', '#121624');
    vec3k(u.sunDir.value, [0.45, 0.75, 0.55], [-0.75, 0.08, 0.62], [-0.4, 0.55, 0.5]);
    color3(u.sunColor.value, '#fff2d8', '#ff8a45', '#9fb2e8');
    u.sunStrength.value = key3(0.35, 1.0, 0.25);
  });
  return (
    <mesh material={mat} renderOrder={-10} frustumCulled={false} raycast={noRay}>
      <sphereGeometry args={[190, 32, 16]} />
    </mesh>
  );
}

function Stars() {
  const geo = useMemo(() => {
    const n = 900;
    const p = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      // Hemisferio superior, más densidad lejos del horizonte.
      const u = Math.random() * Math.PI * 2;
      const y = 0.08 + Math.random() * 0.92;
      const r = Math.sqrt(1 - y * y);
      p.set([Math.cos(u) * r * 175, y * 175, Math.sin(u) * r * 175], i * 3);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(p, 3));
    return g;
  }, []);
  const mat = useMemo(
    () => new THREE.PointsMaterial({ color: '#e9eeff', size: 1.4, sizeAttenuation: false, transparent: true, opacity: 0, depthWrite: false, fog: false }),
    [],
  );
  const moon = useMemo(() => new THREE.MeshBasicMaterial({ color: '#f3f1e8', transparent: true, opacity: 0, fog: false, toneMapped: false }), []);
  const pts = useRef<THREE.Points>(null);
  useFrame(({ clock }) => {
    const n = nightness();
    mat.opacity = n * 0.9;
    moon.opacity = n;
    if (pts.current) {
      pts.current.visible = n > 0.01;
      if (!reducedMotion()) pts.current.rotation.y = clock.elapsedTime * 0.004;
    }
  });
  return (
    <group>
      <points ref={pts} geometry={geo} material={mat} renderOrder={-9} raycast={noRay} />
      <mesh material={moon} position={[-62, 84, 58]} renderOrder={-9} raycast={noRay}>
        <sphereGeometry args={[3.2, 24, 12]} />
      </mesh>
    </group>
  );
}

/** Luz solar/lunar, cielo, niebla y brillo de luminarias según la hora del día. */
export default function Atmosphere() {
  const tod = useStore((s) => s.tod);
  const scene = useThree((s) => s.scene);
  const hemi = useRef<THREE.HemisphereLight>(null);
  const sun = useRef<THREE.DirectionalLight>(null);
  const fill = useRef<THREE.DirectionalLight>(null);
  const fog = useMemo(() => new THREE.Fog('#f4efe6', 70, 160), []);
  scene.fog = fog;

  useFrame((_, dt) => {
    const target = TOD_VALUE[tod];
    TOD.v = reducedMotion() ? target : TOD.v + (target - TOD.v) * Math.min(1, dt * 1.4);
    if (Math.abs(target - TOD.v) < 1e-3) TOD.v = target;

    color3(fog.color, '#f2ede4', '#d9a888', '#161c2e');
    fog.near = key3(70, 55, 45);
    fog.far = key3(160, 150, 135);

    if (hemi.current) {
      color3(hemi.current.color, '#fffaf1', '#ffd2ad', '#6f84b8');
      color3(hemi.current.groundColor, '#cdbda6', '#8f7262', '#1a1d28');
      hemi.current.intensity = key3(1.35, 0.8, 0.2);
    }
    if (sun.current) {
      vec3k(sun.current.position, [14, 24, 18], [-24, 7.5, 17], [-12, 22, 12]);
      color3(sun.current.color, '#fff3e2', '#ff9a5a', '#a8bbeb');
      sun.current.intensity = key3(2.3, 1.9, 0.3);
    }
    if (fill.current) {
      color3(fill.current.color, '#e8eef5', '#8f9fd0', '#3a4a7a');
      fill.current.intensity = key3(0.55, 0.45, 0.12);
    }

    const on = lampsOn();
    const n = nightness();
    M.lamp.emissiveIntensity = on * 3.2;
    M.streetLamp.emissiveIntensity = on * 4.5;
    M.headlight.emissiveIntensity = 0.2 + on * 5;
    M.taillight.emissiveIntensity = 0.15 + on * 3;
    M.pool.opacity = on * 0.55;
    M.beam.opacity = on * 0.09;
    // Vidrios: de noche dejan ver el interior iluminado.
    M.glass.emissive.set('#ffb46b');
    M.glass.emissiveIntensity = on * 0.55;
    M.glass.opacity = 0.3 + n * 0.22;
  });

  return (
    <>
      <SkyDome />
      <Stars />
      <hemisphereLight ref={hemi} args={['#fffaf1', '#cdbda6', 1.35]} />
      <directionalLight
        ref={sun}
        position={[14, 24, 18]}
        intensity={2.3}
        color="#fff3e2"
        castShadow
        shadow-mapSize-width={LOW_POWER ? 1024 : 2048}
        shadow-mapSize-height={LOW_POWER ? 1024 : 2048}
        shadow-camera-left={-22}
        shadow-camera-right={22}
        shadow-camera-top={22}
        shadow-camera-bottom={-22}
        shadow-camera-near={1}
        shadow-camera-far={90}
        shadow-bias={-0.0004}
        shadow-normalBias={0.03}
      />
      <directionalLight ref={fill} position={[-16, 10, -12]} intensity={0.55} color="#e8eef5" />
    </>
  );
}
