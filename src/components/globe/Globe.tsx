import { useEffect, useRef, useState } from 'react';
import * as Cesium from 'cesium';
import { useAppStore, scoreToTrashCanScale } from '../../store/useAppStore';
import { TOUR_STOPS, findFeaturedBlockForStop } from '../../data/tourStops';
import { findTractForCoordinate } from '../../services/spatialJoin';
import type { LitterBlock, NeighborhoodDataset } from '../../types/spatial';
import { TractLayer } from './TractLayer';
import { LitterLayer } from './LitterLayer';
import { TrashCanEntity } from './TrashCanEntity';

interface GlobeProps {
  viewerRef: React.MutableRefObject<Cesium.Viewer | null>;
  dataset: NeighborhoodDataset | undefined;
}

/**
 * Initializes and owns the Cesium.Viewer WebGL lifecycle, optional Cesium Ion
 * 3D Terrain & OSM Buildings, guided-tour camera flights, and click picking.
 */
export function Globe({ viewerRef, dataset }: GlobeProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const buildingsTilesetRef = useRef<Cesium.Cesium3DTileset | null>(null);
  const datasetRef = useRef<NeighborhoodDataset | undefined>(dataset);
  datasetRef.current = dataset;

  // Trigger child layer effects only after the Viewer instance is mounted
  const [viewerReady, setViewerReady] = useState(false);

  const tourStep = useAppStore((s) => s.tourStep);
  const layers = useAppStore((s) => s.layers);
  const setHasIonBuildings = useAppStore((s) => s.setHasIonBuildings);
  const selectBlock = useAppStore((s) => s.selectBlock);
  const setTrashCanTarget = useAppStore((s) => s.setTrashCanTarget);
  const setTourTransitioning = useAppStore((s) => s.setTourTransitioning);

  // 1. Mount Cesium.Viewer once on initial render and destroy cleanly on unmount
  useEffect(() => {
    if (!containerRef.current) return;

    let destroyed = false;
    const rawToken = import.meta.env.VITE_CESIUM_ION_TOKEN as
      | string
      | undefined;
    const hasValidToken = Boolean(
      rawToken &&
        rawToken.trim() !== '' &&
        rawToken !== 'your_cesium_ion_token_here'
    );

    if (hasValidToken) {
      Cesium.Ion.defaultAccessToken = rawToken!.trim();
    } else {
      console.warn(
        '[philly-litter-3d] VITE_CESIUM_ION_TOKEN is missing or set to placeholder. ' +
          'Add a free token from https://ion.cesium.com/tokens to .env for 3D World Terrain and OSM Buildings. ' +
          'Falling back to OpenStreetMap imagery and WGS84 ellipsoid terrain.'
      );
    }

    // Configure Viewer with minimal chrome so our custom React HUD owns the UI
    const viewer = new Cesium.Viewer(containerRef.current, {
      ...(hasValidToken
        ? {}
        : {
            baseLayer: new Cesium.ImageryLayer(
              new Cesium.OpenStreetMapImageryProvider({
                url: 'https://tile.openstreetmap.org/',
              })
            ),
          }),
      baseLayerPicker: false,
      geocoder: false,
      homeButton: false,
      sceneModePicker: false,
      navigationHelpButton: false,
      animation: false,
      timeline: false,
      fullscreenButton: false,
      infoBox: false,
      selectionIndicator: false,
      requestRenderMode: false,
    });

    // Dark atmospheric backdrop that pairs cleanly with the glassmorphic HUD
    viewer.scene.backgroundColor = Cesium.Color.fromCssColorString('#070b14');
    viewer.scene.globe.baseColor = Cesium.Color.fromCssColorString('#0f172a');
    viewer.scene.globe.enableLighting = false;

    // Position camera immediately at Stop 1 overview before data finishes loading
    const initialStop = TOUR_STOPS[0];
    viewer.camera.setView({
      destination: Cesium.Cartesian3.fromDegrees(
        initialStop.cameraPosition[0],
        initialStop.cameraPosition[1],
        initialStop.altitudeMeters
      ),
      orientation: {
        heading: Cesium.Math.toRadians(initialStop.headingDeg),
        pitch: Cesium.Math.toRadians(initialStop.pitchDeg),
        roll: Cesium.Math.toRadians(initialStop.rollDeg),
      },
    });

    viewerRef.current = viewer;
    setViewerReady(true);

    // Load Cesium Ion World Terrain & OSM 3D Buildings asynchronously when tokenized
    if (hasValidToken) {
      void (async () => {
        try {
          const terrainProvider = await Cesium.createWorldTerrainAsync();
          if (!destroyed && !viewer.isDestroyed()) {
            viewer.terrainProvider = terrainProvider;
          }

          const osmBuildings = await Cesium.createOsmBuildingsAsync();
          if (!destroyed && !viewer.isDestroyed()) {
            viewer.scene.primitives.add(osmBuildings);
            buildingsTilesetRef.current = osmBuildings;
            osmBuildings.show = useAppStore.getState().layers.buildings;
            setHasIonBuildings(true);
          }
        } catch (err) {
          console.warn(
            '[philly-litter-3d] Failed to load Cesium Ion Terrain/Buildings; falling back to OSM imagery.',
            err
          );
          if (!destroyed && !viewer.isDestroyed()) {
            viewer.imageryLayers.removeAll();
            viewer.imageryLayers.addImageryProvider(
              new Cesium.OpenStreetMapImageryProvider({
                url: 'https://tile.openstreetmap.org/',
              })
            );
            setHasIonBuildings(false);
          }
        }
      })();
    } else {
      setHasIonBuildings(false);
    }

    // 2. Configure ScreenSpaceEventHandler for click-to-inspect and hover cursor
    const handler = new Cesium.ScreenSpaceEventHandler(viewer.scene.canvas);

    const extractLitterBlockId = (picked: unknown): number | null => {
      if (!picked || typeof picked !== 'object') return null;
      const entity = (picked as { id?: unknown }).id;
      if (entity instanceof Cesium.Entity && typeof entity.id === 'string') {
        if (entity.id.startsWith('litter-block-')) {
          const numeric = Number(entity.id.replace('litter-block-', ''));
          return Number.isFinite(numeric) ? numeric : null;
        }
        if (entity.id.startsWith('litter-icon-')) {
          const numeric = Number(entity.id.replace('litter-icon-', ''));
          return Number.isFinite(numeric) ? numeric : null;
        }
      }
      return null;
    };

    handler.setInputAction(
      (movement: Cesium.ScreenSpaceEventHandler.PositionedEvent) => {
        const currentDataset = datasetRef.current;
        if (!currentDataset) return;

        // Allow picking even if an overlay polygon sits nearby by drilling up to 5 hits
        const picks = viewer.scene.drillPick(movement.position, 5);
        let matchedBlockId: number | null = null;

        for (const hit of picks) {
          const candidateId = extractLitterBlockId(hit);
          if (candidateId !== null) {
            matchedBlockId = candidateId;
            break;
          }
        }

        if (matchedBlockId === null) return;

        const block: LitterBlock | undefined = currentDataset.blocks.find(
          (b) => b.id === matchedBlockId
        );
        if (!block) return;

        const tract = findTractForCoordinate(
          block.midpoint,
          currentDataset.tracts
        );
        if (useAppStore.getState().tourStep !== null) {
          useAppStore.getState().exitTourToFreeRoam();
        }
        selectBlock(block, tract);

        // Smoothly zoom camera into the clicked street block / data point
        viewer.camera.flyTo({
          destination: Cesium.Cartesian3.fromDegrees(
            block.midpoint[0],
            block.midpoint[1] - 0.0014,
            210
          ),
          orientation: {
            heading: Cesium.Math.toRadians(0),
            pitch: Cesium.Math.toRadians(-38),
            roll: 0,
          },
          duration: 1.1,
        });
      },
      Cesium.ScreenSpaceEventType.LEFT_CLICK
    );

    handler.setInputAction(
      (movement: Cesium.ScreenSpaceEventHandler.MotionEvent) => {
        const picked = viewer.scene.pick(movement.endPosition);
        const isBlock = extractLitterBlockId(picked) !== null;
        viewer.canvas.style.cursor = isBlock ? 'pointer' : 'grab';
      },
      Cesium.ScreenSpaceEventType.MOUSE_MOVE
    );

    return () => {
      destroyed = true;
      setViewerReady(false);
      handler.destroy();
      buildingsTilesetRef.current = null;
      viewerRef.current = null;
      if (!viewer.isDestroyed()) {
        viewer.destroy();
      }
    };
  }, [selectBlock, setHasIonBuildings, viewerRef]);

  // 3. Sync 3D Buildings primitive visibility with Zustand layer toggle
  useEffect(() => {
    if (buildingsTilesetRef.current) {
      buildingsTilesetRef.current.show = layers.buildings;
    }
  }, [layers.buildings]);

  // 4. Fly camera and position the 3D trash can for the active Guided Tour stop
  useEffect(() => {
    const viewer = viewerRef.current;
    if (!viewer || viewer.isDestroyed() || tourStep === null) return;

    const stop = TOUR_STOPS[tourStep];
    if (!stop) return;

    setTourTransitioning(true);

    viewer.camera.flyTo({
      destination: Cesium.Cartesian3.fromDegrees(
        stop.cameraPosition[0],
        stop.cameraPosition[1],
        stop.altitudeMeters
      ),
      orientation: {
        heading: Cesium.Math.toRadians(stop.headingDeg),
        pitch: Cesium.Math.toRadians(stop.pitchDeg),
        roll: Cesium.Math.toRadians(stop.rollDeg),
      },
      duration: 1.8,
      complete: () => setTourTransitioning(false),
      cancel: () => setTourTransitioning(false),
    });
  }, [tourStep, setTourTransitioning, viewerRef]);

  // 5. Anchor the reactive 3D trash can onto the featured street block for the active stop
  useEffect(() => {
    if (tourStep === null) return;
    const stop = TOUR_STOPS[tourStep];
    if (!stop) return;

    if (dataset && dataset.blocks.length > 0) {
      const featured = findFeaturedBlockForStop(stop, dataset.blocks);
      if (featured) {
        setTrashCanTarget(
          featured.midpoint,
          scoreToTrashCanScale(featured.score)
        );
        return;
      }
    }

    setTrashCanTarget(stop.cameraPosition, stop.fallbackScale);
  }, [tourStep, dataset, setTrashCanTarget]);

  return (
    <div className="globe-wrapper">
      <div ref={containerRef} className="cesium-container" />
      {viewerReady && viewerRef.current && (
        <>
          <TractLayer
            viewer={viewerRef.current}
            tracts={dataset?.tracts ?? []}
          />
          <LitterLayer
            viewer={viewerRef.current}
            blocks={dataset?.blocks ?? []}
          />
          <TrashCanEntity viewer={viewerRef.current} />
        </>
      )}
    </div>
  );
}
