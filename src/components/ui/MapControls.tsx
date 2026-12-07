import * as Cesium from 'cesium';
import { useState } from 'react';
import { TOUR_STOPS } from '../../data/tourStops';
import { useAppStore } from '../../store/useAppStore';
import type { StudyAreaStats } from '../../types/spatial';
import './MapControls.css';

interface MapControlsProps {
  viewerRef: React.MutableRefObject<Cesium.Viewer | null>;
  stats: StudyAreaStats | undefined;
  isLoading: boolean;
  error: Error | null;
  onRetry: () => void;
}

/**
 * Top-left floating HUD with project title, live API status, layer visibility
 * toggles (3D Buildings, Street Litter Lines, Census Tract Poverty Shading),
 * and color legends.
 */
export function MapControls({
  viewerRef,
  stats,
  isLoading,
  error,
  onRetry,
}: MapControlsProps) {
  const [collapsed, setCollapsed] = useState(false);

  const layers = useAppStore((s) => s.layers);
  const hasIonBuildings = useAppStore((s) => s.hasIonBuildings);
  const toggleLayer = useAppStore((s) => s.toggleLayer);

  const handleResetView = () => {
    const viewer = viewerRef.current;
    if (!viewer || viewer.isDestroyed()) return;
    const overview = TOUR_STOPS[0];

    viewer.camera.flyTo({
      destination: Cesium.Cartesian3.fromDegrees(
        overview.cameraPosition[0],
        overview.cameraPosition[1],
        overview.altitudeMeters
      ),
      orientation: {
        heading: Cesium.Math.toRadians(overview.headingDeg),
        pitch: Cesium.Math.toRadians(overview.pitchDeg),
        roll: Cesium.Math.toRadians(overview.rollDeg),
      },
      duration: 1.4,
    });
  };

  return (
    <div className="map-controls glass-panel">
      <div className="controls-brand-row">
        <div>
          <h1 className="controls-title">Kensington vs. Fishtown</h1>
          <p className="controls-subtitle">
            Philadelphia Litter &amp; Socioeconomic Divide in 3D
          </p>
        </div>
        <button
          type="button"
          className="controls-collapse-btn"
          onClick={() => setCollapsed((c) => !c)}
          aria-expanded={!collapsed}
          title={collapsed ? 'Expand controls' : 'Collapse controls'}
        >
          {collapsed ? '+' : '−'}
        </button>
      </div>

      {/* Live API status pill */}
      {isLoading && (
        <div className="status-banner status-loading">
          <span className="spinner" />
          <span>Loading live Philly Litter &amp; US Census ACS data…</span>
        </div>
      )}

      {error && (
        <div className="status-banner status-error">
          <span>Data load error: {error.message}</span>
          <button
            type="button"
            className="hud-btn hud-btn-secondary hud-btn-sm"
            onClick={onRetry}
          >
            Retry
          </button>
        </div>
      )}

      {!isLoading && !error && stats && (
        <div className="status-banner status-ready">
          <span>
            <strong>{stats.blockCount.toLocaleString()}</strong> street blocks ·{' '}
            <strong>{stats.tractCount}</strong> Census tracts
          </span>
          <button
            type="button"
            className="reset-view-link"
            onClick={handleResetView}
          >
            Overview
          </button>
        </div>
      )}

      {!collapsed && (
        <>
          {/* Layer visibility toggles */}
          <div className="controls-section">
            <div className="controls-section-title">3D Map Layers</div>

            <label className="layer-toggle">
              <input
                type="checkbox"
                checked={layers.litterLines}
                onChange={() => toggleLayer('litterLines')}
              />
              <span>Street Litter Lines</span>
            </label>

            <label className="layer-toggle">
              <input
                type="checkbox"
                checked={layers.censusTracts}
                onChange={() => toggleLayer('censusTracts')}
              />
              <span>Census Tract Poverty Shading</span>
            </label>

            <label
              className={`layer-toggle ${!hasIonBuildings ? 'layer-muted' : ''}`}
              title={
                hasIonBuildings
                  ? 'Toggle Cesium OSM 3D Buildings'
                  : 'Add VITE_CESIUM_ION_TOKEN to .env to enable 3D Buildings'
              }
            >
              <input
                type="checkbox"
                checked={layers.buildings && hasIonBuildings}
                disabled={!hasIonBuildings}
                onChange={() => toggleLayer('buildings')}
              />
              <span>
                3D Buildings{' '}
                {!hasIonBuildings && (
                  <small className="token-hint">(requires Ion token)</small>
                )}
              </span>
            </label>
          </div>

          {/* Color Legends */}
          <div className="controls-section">
            <div className="controls-section-title">Litter Index Score</div>
            <div className="legend-grid">
              <div className="legend-item">
                <span
                  className="legend-swatch"
                  style={{ backgroundColor: '#10b981' }}
                />
                <span>1.00–1.60 Clean</span>
              </div>
              <div className="legend-item">
                <span
                  className="legend-swatch"
                  style={{ backgroundColor: '#84cc16' }}
                />
                <span>1.61–2.30 Low</span>
              </div>
              <div className="legend-item">
                <span
                  className="legend-swatch"
                  style={{ backgroundColor: '#f59e0b' }}
                />
                <span>2.31–3.00 Moderate</span>
              </div>
              <div className="legend-item">
                <span
                  className="legend-swatch"
                  style={{ backgroundColor: '#ef4444' }}
                />
                <span>3.01–4.00 Severe</span>
              </div>
            </div>

            <div className="controls-section-title legend-poverty-title">
              Tract Poverty Rate (ACS 5-Yr)
            </div>
            <div className="poverty-gradient-bar" />
            <div className="poverty-gradient-labels">
              <span>&lt;15% (Lower Poverty)</span>
              <span>&gt;35% (Higher Poverty)</span>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
