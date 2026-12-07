import { create } from 'zustand';
import type {
  BlockSelection,
  LayerVisibility,
  LngLat,
  LitterBlock,
  EnrichedCensusTract,
} from '../types/spatial';

/**
 * Maps a Litter Index score (1.0 - 4.0) linearly to a 3D trash can scale factor:
 *   1.0 -> 0.65x (compact baseline in clean corridors)
 *   4.0 -> 3.80x (towering indicator in severe litter corridors)
 */
export function scoreToTrashCanScale(score: number): number {
  const clamped = Math.min(4.0, Math.max(1.0, score));
  const t = (clamped - 1.0) / 3.0;
  return 0.65 + t * (3.8 - 0.65);
}

interface AppState {
  /** Active tour stop index (0..3), or null when the user is in Free-Roam mode */
  tourStep: number | null;
  /** Whether the 3D buildings tileset is available (requires valid Ion token) */
  hasIonBuildings: boolean;
  /** Currently inspected street block and its containing Census tract */
  selection: BlockSelection | null;
  /** Layer visibility toggles controlled by MapControls */
  layers: LayerVisibility;
  /** Target WGS84 [lon, lat] position for the reactive 3D trash can beacon */
  trashCanPosition: LngLat;
  /** Target scale multiplier for the reactive 3D trash can beacon */
  trashCanTargetScale: number;
  /** Label shown subtly when hovering or inspecting */
  isTourTransitioning: boolean;

  // Actions
  setTourStep: (step: number | null) => void;
  nextTourStep: () => void;
  prevTourStep: () => void;
  exitTourToFreeRoam: () => void;
  restartTour: () => void;
  setHasIonBuildings: (available: boolean) => void;
  selectBlock: (block: LitterBlock, tract: EnrichedCensusTract | null) => void;
  clearSelection: () => void;
  setTrashCanTarget: (position: LngLat, scale: number) => void;
  toggleLayer: (layer: keyof LayerVisibility) => void;
  setTourTransitioning: (transitioning: boolean) => void;
}

const DEFAULT_TRASH_CAN_POS: LngLat = [-75.1265, 39.9835];

export const useAppStore = create<AppState>((set) => ({
  tourStep: 0,
  hasIonBuildings: false,
  selection: null,
  layers: {
    buildings: true,
    litterLines: true,
    censusTracts: true,
  },
  trashCanPosition: DEFAULT_TRASH_CAN_POS,
  trashCanTargetScale: 0.7,
  isTourTransitioning: false,

  setTourStep: (step) => set({ tourStep: step }),

  nextTourStep: () =>
    set((state) => {
      if (state.tourStep === null) return state;
      if (state.tourStep >= 3) {
        return { tourStep: null };
      }
      return { tourStep: state.tourStep + 1 };
    }),

  prevTourStep: () =>
    set((state) => {
      if (state.tourStep === null || state.tourStep <= 0) return state;
      return { tourStep: state.tourStep - 1 };
    }),

  exitTourToFreeRoam: () => set({ tourStep: null }),

  restartTour: () => set({ tourStep: 0, selection: null }),

  setHasIonBuildings: (available) => set({ hasIonBuildings: available }),

  selectBlock: (block, tract) =>
    set({
      selection: { block, tract },
      trashCanPosition: block.midpoint,
      trashCanTargetScale: scoreToTrashCanScale(block.score),
    }),

  clearSelection: () => set({ selection: null }),

  setTrashCanTarget: (position, scale) =>
    set({
      trashCanPosition: position,
      trashCanTargetScale: scale,
    }),

  toggleLayer: (layer) =>
    set((state) => ({
      layers: {
        ...state.layers,
        [layer]: !state.layers[layer],
      },
    })),

  setTourTransitioning: (transitioning) =>
    set({ isTourTransitioning: transitioning }),
}));
