import { useRef } from 'react';
import type * as Cesium from 'cesium';
import { useNeighborhoodData } from './hooks/useNeighborhoodData';
import { Globe } from './components/globe/Globe';
import { MapControls } from './components/ui/MapControls';
import { GuidedTour } from './components/ui/GuidedTour';
import { BlockInspector } from './components/ui/BlockInspector';
import './App.css';

/**
 * Top-level layout owning `viewerRef` and composing the full-bleed Cesium 3D globe
 * with the floating glassmorphic HUD overlays (MapControls, GuidedTour, BlockInspector).
 */
export function App() {
  const viewerRef = useRef<Cesium.Viewer | null>(null);
  const { data, isLoading, error, refetchAll } = useNeighborhoodData();

  return (
    <main className="app-shell">
      <Globe viewerRef={viewerRef} dataset={data} />

      <MapControls
        viewerRef={viewerRef}
        stats={data?.stats}
        isLoading={isLoading}
        error={error instanceof Error ? error : null}
        onRetry={refetchAll}
      />

      <GuidedTour viewerRef={viewerRef} />

      <BlockInspector viewerRef={viewerRef} stats={data?.stats} />
    </main>
  );
}

export default App;
