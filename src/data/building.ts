/**
 * Residencias Álamo — modelo arquitectónico único.
 *
 * Todas las coordenadas están en metros, en planta:
 *   x: de izquierda (0) a derecha (16) mirando el frente.
 *   z: de frente (0, línea municipal) a contrafrente (12).
 * El 3D y el plano 2D se generan a partir de estos datos.
 * Las medidas y superficies son ilustrativas (demo).
 */

export type FloorId = 'pb' | 'p1' | 'p2';
export type Rect = [number, number, number, number]; // x0, z0, x1, z1
export type Pt = [number, number];

export type RoomKind = 'living' | 'bed' | 'wet' | 'kitchen' | 'circ' | 'common' | 'service' | 'ext' | 'patio';

export interface Floor {
  id: FloorId;
  name: string;
  short: string;
  elev: number; // nivel de piso terminado (NPT), m
  h: number; // altura piso a piso, m
  outline: Rect; // volumen cerrado
}

export interface Room {
  id: string;
  floor: FloorId;
  name: string;
  unit?: string;
  kind: RoomKind;
  poly: Pt[];
}

export type Line = 'x' | 'z'; // 'x': muro en x = at, recorre z. 'z': muro en z = at, recorre x.
export interface Wall {
  floor: FloorId;
  line: Line;
  at: number;
  from: number;
  to: number;
  kind: 'ext' | 'int' | 'parapet';
}

export type OpeningKind = 'door' | 'pass' | 'entry' | 'slider' | 'window';
export interface Opening {
  id: string;
  floor: FloorId;
  line: Line;
  at: number;
  from: number;
  to: number;
  kind: OpeningKind;
  sill: number;
  head: number;
  swing?: 1 | -1;
}

/** [tipo, x, z, ancho (x), profundidad (z), lado del respaldo/cabecera] */
export type FurnitureType =
  | 'bed' | 'sofa' | 'table' | 'counter' | 'wc' | 'vanity' | 'shower' | 'tub' | 'wardrobe'
  | 'desk' | 'armchair' | 'plant' | 'reception' | 'bench' | 'bikes' | 'shelves' | 'lounger'
  | 'coffee' | 'planter' | 'pergola' | 'island' | 'sideboard';
export type Side = 'x0' | 'x1' | 'z0' | 'z1';
export type Furniture = [FurnitureType, number, number, number, number, Side?];

export const BUILDING = {
  name: 'Residencias Álamo',
  width: 16,
  depth: 12,
  slab: 0.3,
  roofElev: 9.4,
  parapet: 0.9,
  orientationNote: 'Frente al norte',
};

export const FLOORS: Floor[] = [
  { id: 'pb', name: 'Planta baja', short: 'PB', elev: 0, h: 3.4, outline: [0, 0, 16, 12] },
  { id: 'p1', name: 'Piso 1', short: 'P1', elev: 3.4, h: 3.0, outline: [0, 0, 16, 12] },
  { id: 'p2', name: 'Piso 2', short: 'P2', elev: 6.4, h: 3.0, outline: [0, 0, 12, 12] },
];

export const floorById = (id: FloorId) => FLOORS.find((f) => f.id === id)!;

/** Núcleo de escalera y ascensor: idéntico en las tres plantas. */
export const CORE = {
  rect: [0, 4, 4.5, 12] as Rect,
  stairA: [0.25, 4.6, 1.3, 10.0] as Rect, // tramo que sube hacia el contrafrente
  stairB: [1.3, 4.6, 2.35, 10.0] as Rect, // tramo que vuelve hacia el frente
  landing: [0.25, 10.0, 2.35, 11.75] as Rect,
  lift: [2.65, 10.05, 4.3, 11.75] as Rect,
  hole: [0.25, 4.6, 2.35, 11.75] as Rect,
};

const R = (x0: number, z0: number, x1: number, z1: number): Pt[] => [
  [x0, z0], [x1, z0], [x1, z1], [x0, z1],
];

export const UNITS: Record<string, string> = {
  '1A': 'Depto. 1A · Lapacho',
  '1B': 'Depto. 1B · Tipa',
  '2A': 'Depto. 2A · Jacarandá',
};

export const ROOMS: Room[] = [
  // Planta baja
  { id: 'pb-patio', floor: 'pb', name: 'Patio de acceso', kind: 'patio', poly: R(0, -4, 9, 0) },
  { id: 'pb-acceso', floor: 'pb', name: 'Hall de acceso', kind: 'circ', poly: R(0, 0, 4.5, 4) },
  { id: 'pb-nucleo', floor: 'pb', name: 'Núcleo de circulación', kind: 'circ', poly: R(0, 4, 4.5, 12) },
  { id: 'pb-recepcion', floor: 'pb', name: 'Recepción', kind: 'common', poly: R(4.5, 0, 9, 5.5) },
  { id: 'pb-sanitarios', floor: 'pb', name: 'Sanitarios y office', kind: 'wet', poly: R(4.5, 5.5, 9, 12) },
  { id: 'pb-salon', floor: 'pb', name: 'Salón común', kind: 'common', poly: R(9, 0, 16, 8) },
  { id: 'pb-deposito', floor: 'pb', name: 'Bicicletero y depósito', kind: 'service', poly: R(9, 8, 16, 12) },

  // Piso 1
  { id: 'p1-balcon-a', floor: 'p1', unit: '1A', name: 'Balcón 1A', kind: 'ext', poly: R(4.5, -1.5, 11, 0) },
  { id: 'p1-dorm-a', floor: 'p1', unit: '1A', name: 'Dormitorio 1A', kind: 'bed', poly: R(0, 0, 4.5, 4) },
  { id: 'p1-nucleo', floor: 'p1', name: 'Palier y núcleo', kind: 'circ', poly: R(0, 4, 4.5, 12) },
  { id: 'p1-estar-a', floor: 'p1', unit: '1A', name: 'Estar-comedor 1A', kind: 'living', poly: R(4.5, 0, 11, 5.5) },
  { id: 'p1-cocina-a', floor: 'p1', unit: '1A', name: 'Cocina 1A', kind: 'kitchen', poly: R(11, 0, 16, 3.2) },
  { id: 'p1-bano-a', floor: 'p1', unit: '1A', name: 'Baño 1A', kind: 'wet', poly: R(11, 3.2, 16, 5.5) },
  { id: 'p1-estar-b', floor: 'p1', unit: '1B', name: 'Estar-cocina 1B', kind: 'living', poly: R(4.5, 5.5, 11, 12) },
  { id: 'p1-bano-b', floor: 'p1', unit: '1B', name: 'Baño 1B', kind: 'wet', poly: R(11, 5.5, 16, 7.5) },
  { id: 'p1-dorm-b', floor: 'p1', unit: '1B', name: 'Dormitorio 1B', kind: 'bed', poly: R(11, 7.5, 16, 12) },
  { id: 'p1-balcon-b', floor: 'p1', unit: '1B', name: 'Balcón 1B', kind: 'ext', poly: R(4.5, 12, 11, 13.5) },

  // Piso 2
  { id: 'p2-balcon', floor: 'p2', unit: '2A', name: 'Balcón 2A', kind: 'ext', poly: R(4.5, -1.5, 12, 0) },
  { id: 'p2-dorm-ppal', floor: 'p2', unit: '2A', name: 'Dormitorio principal', kind: 'bed', poly: R(0, 0, 4.5, 4) },
  { id: 'p2-nucleo', floor: 'p2', name: 'Palier y núcleo', kind: 'circ', poly: R(0, 4, 4.5, 12) },
  { id: 'p2-estar', floor: 'p2', unit: '2A', name: 'Estar-comedor', kind: 'living', poly: R(4.5, 0, 12, 5.5) },
  { id: 'p2-cocina', floor: 'p2', unit: '2A', name: 'Cocina', kind: 'kitchen', poly: R(4.5, 5.5, 8, 9) },
  { id: 'p2-bano', floor: 'p2', unit: '2A', name: 'Baño', kind: 'wet', poly: R(4.5, 9, 8, 12) },
  { id: 'p2-pasillo', floor: 'p2', unit: '2A', name: 'Distribuidor', kind: 'circ', poly: R(8, 5.5, 9, 12) },
  { id: 'p2-dorm-2', floor: 'p2', unit: '2A', name: 'Dormitorio 2', kind: 'bed', poly: R(9, 5.5, 12, 12) },
  { id: 'p2-terraza', floor: 'p2', unit: '2A', name: 'Terraza privada', kind: 'ext', poly: R(12, 0, 16, 12) },
];

export const roomById = (id: string) => ROOMS.find((r) => r.id === id);

const W = (floor: FloorId, line: Line, at: number, from: number, to: number, kind: Wall['kind'] = 'int'): Wall => ({
  floor, line, at, from, to, kind,
});

function perimeter(f: Floor): Wall[] {
  const [x0, z0, x1, z1] = f.outline;
  return [
    W(f.id, 'z', z0, x0, x1, 'ext'),
    W(f.id, 'z', z1, x0, x1, 'ext'),
    W(f.id, 'x', x0, z0, z1, 'ext'),
    W(f.id, 'x', x1, z0, z1, 'ext'),
  ];
}

export const WALLS: Wall[] = [
  ...FLOORS.flatMap(perimeter),
  // PB
  W('pb', 'x', 4.5, 0, 12), W('pb', 'z', 4, 0, 4.5), W('pb', 'z', 5.5, 4.5, 9),
  W('pb', 'x', 9, 0, 12), W('pb', 'z', 8, 9, 16),
  // P1
  W('p1', 'x', 4.5, 0, 12), W('p1', 'z', 4, 0, 4.5), W('p1', 'z', 5.5, 4.5, 16),
  W('p1', 'x', 11, 0, 12), W('p1', 'z', 3.2, 11, 16), W('p1', 'z', 7.5, 11, 16),
  // P2
  W('p2', 'x', 4.5, 0, 12), W('p2', 'z', 4, 0, 4.5), W('p2', 'z', 5.5, 4.5, 12),
  W('p2', 'z', 9, 4.5, 8), W('p2', 'x', 8, 5.5, 12), W('p2', 'x', 9, 5.5, 12),
  // Parapetos de la terraza del piso 2
  W('p2', 'z', 0, 12, 16, 'parapet'), W('p2', 'x', 16, 0, 12, 'parapet'), W('p2', 'z', 12, 12, 16, 'parapet'),
];

let oid = 0;
const O = (
  floor: FloorId, line: Line, at: number, from: number, to: number, kind: OpeningKind,
  sill = 0, head = 2.1, swing?: 1 | -1,
): Opening => ({ id: `o${++oid}`, floor, line, at, from, to, kind, sill, head, swing });

const coreOpenings = (f: FloorId, top: number): Opening[] => [
  O(f, 'x', 0, 6, 9, 'window', 0.4, top), // ranura vertical del núcleo, lateral izquierdo
  O(f, 'z', 12, 0.8, 3.8, 'window', 1.0, top), // ventana de la escalera, contrafrente
];

export const OPENINGS: Opening[] = [
  // ——— Planta baja
  O('pb', 'z', 0, 1.0, 3.4, 'entry', 0, 2.5),
  O('pb', 'z', 0, 5.2, 8.4, 'window', 0.5, 2.7),
  O('pb', 'z', 0, 9.6, 15.4, 'window', 0.15, 2.9),
  O('pb', 'x', 16, 1.5, 6.5, 'window', 0.5, 2.7),
  O('pb', 'x', 16, 9, 10.5, 'door', 0, 2.2, -1),
  O('pb', 'z', 12, 5.5, 8, 'window', 1.7, 2.4),
  O('pb', 'z', 12, 10, 14.5, 'window', 1.6, 2.6),
  ...coreOpenings('pb', 2.9),
  O('pb', 'x', 4.5, 1.5, 3.0, 'pass', 0, 2.5),
  O('pb', 'z', 4, 0.5, 4.0, 'pass', 0, 2.6),
  O('pb', 'x', 4.5, 9, 9.9, 'door', 0, 2.1),
  O('pb', 'z', 5.5, 5.2, 6.1, 'door', 0, 2.1),
  O('pb', 'x', 9, 1.5, 4.5, 'pass', 0, 2.6),
  O('pb', 'z', 8, 14, 15, 'door', 0, 2.1),

  // ——— Piso 1
  O('p1', 'z', 0, 1.0, 3.5, 'window', 0.9, 2.35),
  O('p1', 'z', 0, 5.2, 10.4, 'slider', 0, 2.35),
  O('p1', 'z', 0, 12, 15, 'window', 1.0, 2.3),
  O('p1', 'x', 16, 0.6, 2.4, 'window', 1.0, 2.3),
  O('p1', 'x', 16, 3.8, 4.9, 'window', 1.6, 2.2),
  O('p1', 'x', 16, 6.0, 7.0, 'window', 1.6, 2.2),
  O('p1', 'x', 16, 8.5, 11, 'window', 0.9, 2.35),
  O('p1', 'z', 12, 5.2, 10.4, 'slider', 0, 2.35),
  O('p1', 'z', 12, 12, 15, 'window', 0.9, 2.35),
  O('p1', 'x', 0, 0.8, 3.2, 'window', 0.3, 2.4),
  ...coreOpenings('p1', 2.6),
  O('p1', 'x', 4.5, 1.6, 2.5, 'door', 0, 2.1, -1),
  O('p1', 'x', 4.5, 4.5, 5.4, 'door', 0, 2.1),
  O('p1', 'x', 4.5, 7.0, 7.9, 'door', 0, 2.1),
  O('p1', 'x', 11, 0.6, 2.6, 'pass', 0, 2.3),
  O('p1', 'x', 11, 4.3, 5.1, 'door', 0, 2.1),
  O('p1', 'x', 11, 6.3, 7.1, 'door', 0, 2.1),
  O('p1', 'x', 11, 9, 9.9, 'door', 0, 2.1),

  // ——— Piso 2
  O('p2', 'z', 0, 1.0, 3.5, 'window', 0.9, 2.35),
  O('p2', 'z', 0, 5.2, 11.4, 'slider', 0, 2.35),
  O('p2', 'x', 12, 0.8, 4.6, 'slider', 0, 2.35),
  O('p2', 'x', 12, 8, 11, 'slider', 0, 2.35),
  O('p2', 'z', 12, 5.5, 7, 'window', 1.6, 2.2),
  O('p2', 'z', 12, 9.6, 11.4, 'window', 0.9, 2.35),
  O('p2', 'x', 0, 0.8, 3.2, 'window', 0.3, 2.4),
  ...coreOpenings('p2', 2.6),
  O('p2', 'x', 4.5, 1.6, 2.5, 'door', 0, 2.1, -1),
  O('p2', 'x', 4.5, 4.5, 5.4, 'door', 0, 2.1),
  O('p2', 'z', 5.5, 5.0, 7.6, 'pass', 0, 2.3),
  O('p2', 'z', 5.5, 8.05, 8.95, 'pass', 0, 2.3),
  O('p2', 'x', 8, 10, 10.8, 'door', 0, 2.1, -1),
  O('p2', 'x', 9, 7, 7.9, 'door', 0, 2.1),
];

export const FURNITURE: Record<string, Furniture[]> = {
  'pb-patio': [['planter', 0.3, -3.75, 3.4, 0.7], ['planter', 5.2, -3.75, 3.5, 0.7], ['bench', 5.6, -1.6, 2.2, 0.5], ['plant', 4.3, -0.7, 0.6, 0.6]],
  'pb-acceso': [['bench', 0.25, 1.1, 0.5, 1.6], ['plant', 3.7, 0.4, 0.6, 0.6]],
  'pb-recepcion': [['reception', 5.2, 3.6, 2.6, 0.7, 'z1'], ['armchair', 7.6, 0.6, 0.8, 0.8, 'x1'], ['armchair', 7.6, 1.7, 0.8, 0.8, 'x1'], ['plant', 8.2, 4.7, 0.6, 0.6]],
  'pb-sanitarios': [['counter', 8.3, 6.1, 0.6, 2.6], ['wc', 4.8, 11.15, 0.45, 0.7], ['wc', 5.8, 11.15, 0.45, 0.7], ['vanity', 7.0, 11.4, 1.6, 0.5]],
  'pb-salon': [['sofa', 9.8, 6.6, 2.6, 0.9, 'z1'], ['sofa', 12.8, 6.6, 2.6, 0.9, 'z1'], ['coffee', 10.5, 5.2, 1.2, 0.6], ['coffee', 13.5, 5.2, 1.2, 0.6],
    ['table', 11.4, 1.6, 2.4, 1.0], ['plant', 15.3, 0.5, 0.6, 0.6], ['plant', 9.4, 7.2, 0.6, 0.6], ['armchair', 15.0, 3.8, 0.8, 0.8, 'x1']],
  'pb-deposito': [['shelves', 9.3, 8.25, 3.2, 0.5], ['bikes', 10.0, 11.0, 4.6, 0.7]],

  'p1-balcon-a': [['plant', 4.8, -1.2, 0.5, 0.5], ['plant', 10.4, -1.2, 0.5, 0.5], ['armchair', 6.0, -1.25, 0.7, 0.7, 'z1'], ['armchair', 7.0, -1.25, 0.7, 0.7, 'z1']],
  'p1-dorm-a': [['bed', 1.3, 2.0, 1.6, 2.0, 'z1'], ['wardrobe', 3.3, 3.4, 1.1, 0.55]],
  'p1-estar-a': [['sofa', 5.3, 3.3, 2.4, 0.9, 'z1'], ['coffee', 5.9, 2.0, 1.2, 0.6], ['table', 8.4, 1.6, 1.6, 0.9], ['plant', 10.3, 4.8, 0.5, 0.5]],
  'p1-cocina-a': [['counter', 11.6, 0.15, 4.2, 0.6], ['counter', 15.25, 0.75, 0.6, 2.2], ['island', 12.4, 1.8, 1.6, 0.7]],
  'p1-bano-a': [['wc', 12.4, 4.8, 0.45, 0.6], ['vanity', 11.15, 3.5, 0.5, 1.0], ['shower', 14.6, 3.35, 1.25, 2.0]],
  'p1-estar-b': [['counter', 5.9, 5.65, 3.6, 0.6], ['island', 6.6, 7.2, 2.0, 0.8], ['sofa', 7.2, 9.5, 2.4, 0.9, 'z0'], ['coffee', 7.8, 10.8, 1.2, 0.6], ['table', 9.0, 7.3, 1.4, 0.9], ['plant', 4.8, 11.3, 0.5, 0.5]],
  'p1-bano-b': [['wc', 15.2, 6.0, 0.6, 0.45], ['vanity', 11.15, 5.65, 0.5, 0.6], ['shower', 12.6, 5.65, 1.6, 1.0]],
  'p1-dorm-b': [['bed', 12.5, 7.65, 1.6, 2.0, 'z0'], ['wardrobe', 15.3, 7.65, 0.55, 0.8], ['desk', 12.2, 11.3, 1.4, 0.55]],
  'p1-balcon-b': [['plant', 4.8, 12.8, 0.5, 0.5], ['armchair', 8.0, 12.55, 0.7, 0.7, 'z0'], ['armchair', 9.0, 12.55, 0.7, 0.7, 'z0']],

  'p2-balcon': [['plant', 4.8, -1.2, 0.5, 0.5], ['plant', 11.4, -1.2, 0.5, 0.5], ['planter', 6.0, -1.4, 4.4, 0.4]],
  'p2-dorm-ppal': [['bed', 1.2, 2.0, 1.8, 2.0, 'z1'], ['wardrobe', 3.3, 3.4, 1.1, 0.55]],
  'p2-estar': [['sofa', 5.4, 3.4, 2.6, 0.9, 'z1'], ['coffee', 6.1, 2.1, 1.2, 0.6], ['armchair', 4.75, 0.6, 0.8, 0.8, 'x0'], ['table', 8.9, 1.5, 2.0, 1.0], ['sideboard', 9.0, 4.95, 2.0, 0.45], ['plant', 11.3, 4.8, 0.5, 0.5]],
  'p2-cocina': [['counter', 4.65, 6.0, 0.6, 2.85], ['counter', 5.25, 8.25, 2.6, 0.6]],
  'p2-bano': [['tub', 4.65, 9.15, 0.75, 1.7], ['wc', 5.7, 11.3, 0.45, 0.6], ['vanity', 7.4, 9.2, 0.5, 0.75]],
  'p2-dorm-2': [['bed', 9.9, 5.65, 1.4, 1.9, 'z0'], ['wardrobe', 9.15, 9.3, 0.6, 1.6], ['desk', 10.3, 11.35, 1.4, 0.5]],
  'p2-terraza': [['pergola', 12.2, 0.4, 3.6, 4.6], ['table', 13.3, 1.8, 1.4, 0.9], ['lounger', 14.9, 6.0, 0.7, 1.8], ['lounger', 14.9, 8.2, 0.7, 1.8],
    ['planter', 15.35, 0.3, 0.45, 3.0], ['planter', 12.3, 11.35, 3.4, 0.45], ['plant', 12.6, 6.4, 0.6, 0.6]],
};

// ——— Utilidades de cálculo
export function polyArea(poly: Pt[]): number {
  let a = 0;
  for (let i = 0; i < poly.length; i++) {
    const [x1, z1] = poly[i];
    const [x2, z2] = poly[(i + 1) % poly.length];
    a += x1 * z2 - x2 * z1;
  }
  return Math.abs(a) / 2;
}

export function polyBounds(poly: Pt[]): Rect {
  const xs = poly.map((p) => p[0]);
  const zs = poly.map((p) => p[1]);
  return [Math.min(...xs), Math.min(...zs), Math.max(...xs), Math.max(...zs)];
}

export function polyCentroid(poly: Pt[]): Pt {
  const [x0, z0, x1, z1] = polyBounds(poly);
  return [(x0 + x1) / 2, (z0 + z1) / 2];
}

export const roomArea = (r: Room) => polyArea(r.poly);
export const roomsOf = (f: FloorId) => ROOMS.filter((r) => r.floor === f);
export const isOutdoor = (r: Room) => r.kind === 'ext' || r.kind === 'patio';

export function floorTotals(f: FloorId) {
  const rooms = roomsOf(f);
  const covered = rooms.filter((r) => !isOutdoor(r)).reduce((s, r) => s + roomArea(r), 0);
  const open = rooms.filter(isOutdoor).reduce((s, r) => s + roomArea(r), 0);
  return { covered, open };
}

export const fmt = (n: number, d = 1) => n.toLocaleString('es-AR', { minimumFractionDigits: d, maximumFractionDigits: d });
export const fmtLevel = (e: number) => `${e >= 0 ? '+' : '−'}${fmt(Math.abs(e), 2)}`;

export const KIND_LABEL: Record<RoomKind, string> = {
  living: 'Estar', bed: 'Dormitorio', wet: 'Sanitario', kitchen: 'Cocina', circ: 'Circulación',
  common: 'Uso común', service: 'Servicio', ext: 'Exterior privado', patio: 'Exterior común',
};

// ——— Muros: partición por aberturas (usado por el 3D y el plano)
export const wallThickness = (w: Wall) => (w.kind === 'ext' ? 0.25 : w.kind === 'parapet' ? 0.2 : 0.12);
export const wallHeight = (w: Wall) => (w.kind === 'parapet' ? 1.1 : floorById(w.floor).h - BUILDING.slab);

export interface WallPiece { a: number; b: number; y0: number; y1: number }

export function openingsOnWall(w: Wall): Opening[] {
  return OPENINGS.filter(
    (o) => o.floor === w.floor && o.line === w.line && Math.abs(o.at - w.at) < 1e-6 && o.from >= w.from - 1e-6 && o.to <= w.to + 1e-6,
  ).sort((p, q) => p.from - q.from);
}

/** Devuelve las piezas macizas del muro; maxH recorta la altura (vista de corte). */
export function wallPieces(w: Wall, maxH = Infinity): WallPiece[] {
  const H = Math.min(wallHeight(w), maxH);
  const t = wallThickness(w);
  const ext = w.kind === 'ext' ? t / 2 : 0;
  const start = w.from - ext;
  const end = w.to + ext;
  const ops = openingsOnWall(w);
  const out: WallPiece[] = [];
  let cur = start;
  for (const o of ops) {
    if (o.from > cur) out.push({ a: cur, b: o.from, y0: 0, y1: H });
    if (o.sill > 0) out.push({ a: o.from, b: o.to, y0: 0, y1: Math.min(o.sill, H) });
    if (o.head < H) out.push({ a: o.from, b: o.to, y0: o.head, y1: H });
    cur = o.to;
  }
  if (cur < end) out.push({ a: cur, b: end, y0: 0, y1: H });
  return out.filter((p) => p.y1 - p.y0 > 0.005 && p.b - p.a > 0.005);
}
