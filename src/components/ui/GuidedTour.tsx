import type * as Cesium from 'cesium';
import { TOUR_STOPS } from '../../data/tourStops';
import { useAppStore } from '../../store/useAppStore';
import './GuidedTour.css';

interface GuidedTourProps {
  viewerRef: React.MutableRefObject<Cesium.Viewer | null>;
}

/**
 * Bottom-left 4-stop narrative tour card with Next, Previous, step dots,
 * and "Skip to Free Explore" transition into interactive Free-Roam mode.
 */
export function GuidedTour({ viewerRef }: GuidedTourProps) {
  const tourStep = useAppStore((s) => s.tourStep);
  const isTransitioning = useAppStore((s) => s.isTourTransitioning);
  const setTourStep = useAppStore((s) => s.setTourStep);
  const nextTourStep = useAppStore((s) => s.nextTourStep);
  const prevTourStep = useAppStore((s) => s.prevTourStep);
  const exitTourToFreeRoam = useAppStore((s) => s.exitTourToFreeRoam);
  const restartTour = useAppStore((s) => s.restartTour);

  if (tourStep === null) {
    return (
      <div className="free-roam-pill glass-panel">
        <div className="free-roam-status">
          <span className="pulse-dot" />
          <span>Free Explore Active — Click any street block to inspect</span>
        </div>
        <button
          type="button"
          className="hud-btn hud-btn-secondary hud-btn-sm"
          onClick={() => {
            if (viewerRef.current) {
              viewerRef.current.camera.cancelFlight();
            }
            restartTour();
          }}
        >
          Replay Tour
        </button>
      </div>
    );
  }

  const stop = TOUR_STOPS[tourStep];
  if (!stop) return null;

  const isFirst = tourStep === 0;
  const isLast = tourStep === TOUR_STOPS.length - 1;

  return (
    <aside className="guided-tour glass-panel" aria-label="Guided Camera Tour">
      <div className="tour-header">
        <span className="tour-step-badge">
          {stop.stepNumber} / {TOUR_STOPS.length}
        </span>
        <span className="tour-subtitle">{stop.subtitle}</span>
        <button
          type="button"
          className="tour-skip-btn"
          onClick={() => {
            if (viewerRef.current) {
              viewerRef.current.camera.cancelFlight();
            }
            exitTourToFreeRoam();
          }}
        >
          Skip to Free Explore →
        </button>
      </div>

      <h2 className="tour-title">{stop.title}</h2>
      <p className="tour-narrative">{stop.narrative}</p>

      <div className="tour-footer">
        <div className="tour-dots" role="tablist" aria-label="Tour Stops">
          {TOUR_STOPS.map((item, idx) => (
            <button
              key={item.id}
              type="button"
              className={`tour-dot ${idx === tourStep ? 'active' : ''}`}
              aria-label={`Go to Stop ${idx + 1}: ${item.title}`}
              aria-selected={idx === tourStep}
              onClick={() => setTourStep(idx)}
            />
          ))}
        </div>

        <div className="tour-actions">
          <button
            type="button"
            className="hud-btn hud-btn-secondary"
            disabled={isFirst}
            onClick={prevTourStep}
          >
            Previous
          </button>
          {isLast ? (
            <button
              type="button"
              className="hud-btn hud-btn-primary"
              onClick={exitTourToFreeRoam}
            >
              Explore on My Own
            </button>
          ) : (
            <button
              type="button"
              className="hud-btn hud-btn-primary"
              onClick={nextTourStep}
            >
              {isTransitioning ? 'Flying…' : 'Next Stop'}
            </button>
          )}
        </div>
      </div>
    </aside>
  );
}
