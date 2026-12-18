import { create } from 'zustand';
import { FloorId, roomById } from './data/building';

export type FloorSel = 'all' | FloorId;
export type ViewId = 'persp' | 'front' | 'back' | 'left' | 'right' | 'top';
export type TodId = 'dia' | 'tarde' | 'noche';

interface State {
  tod: TodId;
  life: boolean;
  spin: boolean;
  setTod: (t: TodId) => void;
  setLife: (v: boolean) => void;
  setSpin: (v: boolean) => void;
  floor: FloorSel;
  room: string | null;
  view: ViewId;
  cut: boolean;
  exploded: boolean;
  tab: '3d' | 'plan';
  frame: number;
  hoverRoom: string | null;
  hoverFloor: FloorId | null;
  setFloor: (f: FloorSel) => void;
  setRoom: (id: string | null) => void;
  setView: (v: ViewId) => void;
  setCut: (v: boolean) => void;
  setExploded: (v: boolean) => void;
  setTab: (t: '3d' | 'plan') => void;
  reframe: () => void;
  setHoverRoom: (id: string | null) => void;
  setHoverFloor: (id: FloorId | null) => void;
}

export const useStore = create<State>((set, get) => ({
  tod: 'dia',
  life: true,
  spin: false,
  setTod: (t) => set({ tod: t }),
  setLife: (v) => set({ life: v }),
  setSpin: (v) => set({ spin: v }),
  floor: 'all',
  room: null,
  view: 'persp',
  cut: true,
  exploded: false,
  tab: '3d',
  frame: 0,
  hoverRoom: null,
  hoverFloor: null,
  setFloor: (f) => {
    const r = get().room ? roomById(get().room!) : undefined;
    set({
      floor: f,
      room: r && r.floor === f ? r.id : null,
      exploded: f === 'all' ? get().exploded : false,
      hoverFloor: null,
      frame: get().frame + 1,
    });
  },
  setRoom: (id) => {
    if (!id) return set({ room: null });
    const r = roomById(id);
    if (!r) return;
    const changed = get().floor !== r.floor;
    set({ room: id, floor: r.floor, exploded: false, frame: changed ? get().frame + 1 : get().frame });
  },
  setView: (v) => set({ view: v, frame: get().frame + 1 }),
  setCut: (v) => set({ cut: v, frame: get().frame + 1 }),
  setExploded: (v) => set({ exploded: v, frame: get().frame + 1 }),
  setTab: (t) => set({ tab: t }),
  reframe: () => set({ frame: get().frame + 1 }),
  setHoverRoom: (id) => set({ hoverRoom: id }),
  setHoverFloor: (id) => set({ hoverFloor: id }),
}));
