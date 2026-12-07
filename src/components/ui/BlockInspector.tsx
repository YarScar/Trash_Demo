import * as Cesium from 'cesium';
import { useAppStore, scoreToTrashCanScale } from '../../store/useAppStore';
import { getLitterSeverity } from '../../services/spatialJoin';
import type { StudyAreaStats } from '../../types/spatial';
import './BlockInspector.css';

interface BlockInspectorProps {
  viewerRef: React.MutableRefObject<Cesium.Viewer | null>;
  stats: StudyAreaStats | undefined;
}

const usdFormatter = new Intl.NumberFormat('en-US', {
  style: 'currency',
  currency: 'USD',
  maximumFractionDigits: 0,
});

/**
 * Right-side detail panel displaying the selected street block's Litter Index score,
 * neighborhood zone, reactive 3D trash can scale, and containing Census Tract's
 * ACS 5-Year Median Household Income and Poverty Rate with study-area comparisons.
 */
export function BlockInspector({ viewerRef, stats }: BlockInspectorProps) {
  const selection = useAppStore((s) => s.selection);
  const clearSelection = useAppStore((s) => s.clearSelection);

  if (!selection) {
    return null;
  }

  const { block, tract } = selection;
  const severity = getLitterSeverity(block.score);
  const trashCanScale = scoreToTrashCanScale(block.score);

  const avgScore = stats?.averageLitterScore ?? 2.0;
  const avgPoverty = stats?.averagePovertyRate ?? 22.0;
  const avgIncome = stats?.averageMedianIncome ?? 55000;

  const povertyRate = tract?.demographics?.povertyRate ?? null;
  const medianIncome = tract?.demographics?.medianIncome ?? null;

  const scorePct = Math.min(100, Math.max(0, ((block.score - 1) / 3) * 100));
  const avgScorePct = Math.min(100, Math.max(0, ((avgScore - 1) / 3) * 100));

  const povertyPct =
    povertyRate !== null ? Math.min(100, Math.max(0, (povertyRate / 60) * 100)) : 0;
  const avgPovertyPct = Math.min(100, Math.max(0, (avgPoverty / 60) * 100));

  const incomePct =
    medianIncome !== null
      ? Math.min(100, Math.max(0, (medianIncome / 120000) * 100))
      : 0;
  const avgIncomePct = Math.min(100, Math.max(0, (avgIncome / 120000) * 100));

  const handleFlyToBlock = () => {
    const viewer = viewerRef.current;
    if (!viewer || viewer.isDestroyed()) return;

    viewer.camera.flyTo({
      destination: Cesium.Cartesian3.fromDegrees(
        block.midpoint[0],
        block.midpoint[1] - 0.0018,
        240
      ),
      orientation: {
        heading: Cesium.Math.toRadians(0),
        pitch: Cesium.Math.toRadians(-38),
        roll: 0,
      },
      duration: 1.2,
    });
  };

  return (
    <aside
      className="block-inspector glass-panel"
      aria-label="Block and Tract Inspector"
    >
      <div className="inspector-top">
        <div className="inspector-badges">
          <span
            className={`zone-badge ${
              block.neighborhoodZone === 'Fishtown'
                ? 'zone-fishtown'
                : 'zone-kensington'
            }`}
          >
            {block.neighborhoodZone}
          </span>
          {block.year && <span className="year-badge">{block.year} Survey</span>}
        </div>
        <button
          type="button"
          className="inspector-close"
          onClick={clearSelection}
          aria-label="Close inspector"
        >
          ×
        </button>
      </div>

      <h3 className="inspector-street">{block.streetName}</h3>
      <div className="inspector-coords">
        Block #{block.id} · {block.midpoint[1].toFixed(5)}°N,{' '}
        {Math.abs(block.midpoint[0]).toFixed(5)}°W
      </div>

      {/* Litter Index Section */}
      <div className="inspector-section">
        <div className="metric-header">
          <span className="metric-label">Litter Index Score</span>
          <span
            className="severity-badge"
            style={{
              color: severity.color,
              borderColor: `${severity.color}66`,
              backgroundColor: `${severity.color}1f`,
            }}
          >
            {severity.label}
          </span>
        </div>

        <div className="metric-primary-row">
          <span className="metric-value-lg">{block.score.toFixed(2)}</span>
          <span className="metric-scale-note">
            / 4.00 · 3D Bin Scale: <strong>{trashCanScale.toFixed(2)}x</strong>
          </span>
        </div>

        <div className="comparison-track">
          <div
            className="comparison-fill"
            style={{ width: `${scorePct}%`, backgroundColor: severity.color }}
          />
          <div
            className="comparison-avg-marker"
            style={{ left: `${avgScorePct}%` }}
            title={`Study-area average: ${avgScore.toFixed(2)}`}
          />
        </div>
        <div className="comparison-caption">
          <span>1.0 Clean</span>
          <span>Study Avg: {avgScore.toFixed(2)}</span>
          <span>4.0 Severe</span>
        </div>
      </div>

      {/* Census Tract Socioeconomic Section */}
      <div className="inspector-section">
        <div className="metric-header">
          <span className="metric-label">Census Tract Context</span>
          <span className="tract-id-pill">
            {tract ? tract.name : 'Outside Study Tracts'}
          </span>
        </div>

        {tract && tract.demographics ? (
          <>
            <div className="tract-geoid">GEOID {tract.geoid} (ACS 5-Year)</div>

            <div className="tract-metric">
              <div className="tract-metric-row">
                <span>Median Household Income</span>
                <strong>
                  {medianIncome !== null
                    ? usdFormatter.format(medianIncome)
                    : 'Suppressed / N/A'}
                </strong>
              </div>
              {medianIncome !== null && (
                <>
                  <div className="comparison-track">
                    <div
                      className="comparison-fill fill-income"
                      style={{ width: `${incomePct}%` }}
                    />
                    <div
                      className="comparison-avg-marker"
                      style={{ left: `${avgIncomePct}%` }}
                      title={`Study-area avg: ${usdFormatter.format(avgIncome)}`}
                    />
                  </div>
                  <div className="comparison-caption">
                    <span>$0</span>
                    <span>Avg: {usdFormatter.format(avgIncome)}</span>
                    <span>$120k+</span>
                  </div>
                </>
              )}
            </div>

            <div className="tract-metric">
              <div className="tract-metric-row">
                <span>Tract Poverty Rate</span>
                <strong>
                  {povertyRate !== null
                    ? `${povertyRate.toFixed(1)}%`
                    : 'Unavailable'}
                </strong>
              </div>
              {povertyRate !== null && (
                <>
                  <div className="comparison-track">
                    <div
                      className="comparison-fill fill-poverty"
                      style={{ width: `${povertyPct}%` }}
                    />
                    <div
                      className="comparison-avg-marker"
                      style={{ left: `${avgPovertyPct}%` }}
                      title={`Study-area avg: ${avgPoverty.toFixed(1)}%`}
                    />
                  </div>
                  <div className="comparison-caption">
                    <span>0%</span>
                    <span>Avg: {avgPoverty.toFixed(1)}%</span>
                    <span>60%+</span>
                  </div>
                </>
              )}
            </div>
          </>
        ) : (
          <p className="tract-missing">
            Socioeconomic attributes were not available for this boundary point.
          </p>
        )}
      </div>

      <button
        type="button"
        className="hud-btn hud-btn-primary inspector-fly-btn"
        onClick={handleFlyToBlock}
      >
        Zoom Camera to Block
      </button>
    </aside>
  );
}
