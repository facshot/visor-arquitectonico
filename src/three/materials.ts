import * as THREE from 'three';
import type { RoomKind } from '../data/building';

export const IVORY = new THREE.Color('#f4efe6');
export const TERRACOTTA = '#c0643a';

const std = (color: string, extra: Partial<THREE.MeshStandardMaterialParameters> = {}) =>
  new THREE.MeshStandardMaterial({ color, roughness: 0.85, metalness: 0, ...extra });

/** Materiales compartidos de mobiliario y sitio (no se tiñen por nivel). */
export const M = {
  wood: std('#b88a5f', { roughness: 0.7 }),
  woodLight: std('#d9c3a2', { roughness: 0.75 }),
  fabric: std('#ece6db'),
  fabric2: std('#c8b9a3'),
  throw: std('#b9653f'),
  stoneDark: std('#4a4643', { roughness: 0.5 }),
  white: std('#f5f2ec', { roughness: 0.4 }),
  metal: std('#857f78', { roughness: 0.45, metalness: 0.3 }),
  liftDoor: std('#bdb7af', { roughness: 0.35, metalness: 0.4 }),
  green: std('#7b8b52', { flatShading: true }),
  green2: std('#5f7043', { flatShading: true }),
  trunk: std('#6d5a48'),
  pot: std('#b5683f'),
  terracotta: std('#b65a34', { roughness: 0.75 }),
  concrete: std('#d4cbbd'),
  gravel: std('#c9c2b6', { roughness: 1 }),
  pavers: std('#d8d0c3'),
  sidewalk: std('#cdc6ba'),
  street: std('#9c9790', { roughness: 0.95 }),
  lawn: std('#b3b285'),
  soil: std('#8a7461'),
  frame: std('#2a2927', { roughness: 0.5, metalness: 0.2 }),
  cap: std('#2b2a28', { roughness: 0.9 }),
  glass: new THREE.MeshStandardMaterial({
    color: '#a7c0c6', transparent: true, opacity: 0.3, roughness: 0.05, metalness: 0.1, depthWrite: false,
  }),
  railGlass: new THREE.MeshStandardMaterial({
    color: '#b9cfd3', transparent: true, opacity: 0.22, roughness: 0.05, depthWrite: false,
  }),
  // Luminarias: el brillo lo anima Atmosphere según la hora del día.
  lamp: std('#f7f1e6', { emissive: '#ffcf96', emissiveIntensity: 0, roughness: 0.4 }),
  streetLamp: std('#e9e4da', { emissive: '#ffd59e', emissiveIntensity: 0, roughness: 0.4 }),
  headlight: std('#f4f2ec', { emissive: '#fff3d6', emissiveIntensity: 0.2, roughness: 0.2 }),
  taillight: std('#7a1d16', { emissive: '#ff2a12', emissiveIntensity: 0.15, roughness: 0.3 }),
  carGlass: std('#2c3338', { roughness: 0.15, metalness: 0.4 }),
  tire: std('#1f1e1d', { roughness: 0.9 }),
  pole: std('#3a3936', { roughness: 0.5, metalness: 0.4 }),
  pool: new THREE.MeshBasicMaterial({
    color: '#ffc98a', transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false,
  }),
  beam: new THREE.MeshBasicMaterial({
    color: '#fff0cf', transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false,
  }),
};

export const FLOOR_COLOR: Record<RoomKind, string> = {
  living: '#cdae88', bed: '#d2b893', wet: '#dcd7cd', kitchen: '#d5cfc3', circ: '#d3cbbe',
  common: '#d8ccb6', service: '#c9c2b6', ext: '#b4946f', patio: '#d5cdc0',
};

/** Materiales de estructura de un nivel: se tiñen al pasar el mouse o se atenúan como contexto. */
export function levelMaterials() {
  return {
    extWall: std('#e7ddcc'),
    intWall: std('#f2ece2'),
    slab: std('#d8cebd'),
  };
}
export type LevelMats = ReturnType<typeof levelMaterials>;

export const BASE_LEVEL_COLORS = { extWall: '#e7ddcc', intWall: '#f2ece2', slab: '#d8cebd' };
