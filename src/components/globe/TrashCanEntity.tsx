import { useEffect, useRef, useState } from 'react';
import * as Cesium from 'cesium';
import { useAppStore } from '../../store/useAppStore';

interface TrashCanEntityProps {
  viewer: Cesium.Viewer;
}

const TRASH_CAN_MODEL_URL = '/models/trashcan.glb';

/**
 * Reactive 3D Trash Can Beacon:
 * - Checks via a lightweight HEAD request if `/models/trashcan.glb` exists.
 * - If present, renders `Cesium.ModelGraphics` scaled by `CallbackProperty`.
 * - If absent (or Vite SPA returns text/html), seamlessly builds a procedural
 *   3D metallic trash can using stacked `Cesium.CylinderGraphics` components
 *   (tapered body, rim, domed lid, handle) plus a ground beacon ring.
 * - Smoothly interpolates (`lerp`) position and scale in `viewer.scene.preUpdate`.
 */
export function TrashCanEntity({ viewer }: TrashCanEntityProps) {
  const [hasGlbModel, setHasGlbModel] = useState<boolean | null>(null);

  const targetPosition = useAppStore((s) => s.trashCanPosition);
  const targetScale = useAppStore((s) => s.trashCanTargetScale);

  // Mutable animation state read every frame by Cesium CallbackProperty
  const targetPosRef = useRef<[number, number]>(targetPosition);
  const targetScaleRef = useRef<number>(targetScale);
  const currentPosRef = useRef<[number, number]>(targetPosition);
  const currentScaleRef = useRef<number>(targetScale);
  const lastFrameTimeRef = useRef<number | null>(null);

  targetPosRef.current = targetPosition;
  targetScaleRef.current = targetScale;

  // 1. Check whether an optional custom GLB model has been placed in public/models/
  useEffect(() => {
    let cancelled = false;

    void (async () => {
      try {
        const res = await fetch(TRASH_CAN_MODEL_URL, { method: 'HEAD' });
        const contentType = res.headers.get('content-type') ?? '';
        // Vite's dev server returns 200 text/html for missing static files (SPA fallback)
        const isActualBinaryModel =
          res.ok && !contentType.toLowerCase().includes('text/html');
        if (!cancelled) {
          setHasGlbModel(isActualBinaryModel);
        }
      } catch {
        if (!cancelled) {
          setHasGlbModel(false);
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, []);

  // 2. Smoothly lerp current position & scale toward targets inside scene.preUpdate
  useEffect(() => {
    const removeListener = viewer.scene.preUpdate.addEventListener(() => {
      const now = performance.now();
      const dt =
        lastFrameTimeRef.current !== null
          ? Math.min(0.05, (now - lastFrameTimeRef.current) / 1000)
          : 0.016;
      lastFrameTimeRef.current = now;

      const alpha = Math.min(1, dt * 6.5);

      const [tLon, tLat] = targetPosRef.current;
      const [cLon, cLat] = currentPosRef.current;

      currentPosRef.current = [
        cLon + (tLon - cLon) * alpha,
        cLat + (tLat - cLat) * alpha,
      ];

      currentScaleRef.current +=
        (targetScaleRef.current - currentScaleRef.current) * alpha;
    });

    return () => {
      removeListener();
    };
  }, [viewer]);

  // 3. Create Cesium entity / procedural parts once model availability is determined
  useEffect(() => {
    if (hasGlbModel === null || viewer.isDestroyed()) return;

    const ds = new Cesium.CustomDataSource('trash-can-beacon');
    void viewer.dataSources.add(ds);

    const getGroundHeight = (lon: number, lat: number): number => {
      const carto = Cesium.Cartographic.fromDegrees(lon, lat);
      const sampled = viewer.scene.globe.getHeight(carto);
      return typeof sampled === 'number' && Number.isFinite(sampled)
        ? sampled
        : 0;
    };

    // Subtle glowing ground halo so the beacon remains readable from high altitude.
    // Using ClassificationType.TERRAIN with outline: false avoids Cesium warnings
    // about outlines or missing height properties on terrain-clamped ellipses.
    ds.entities.add({
      id: 'trash-can-halo',
      position: new Cesium.CallbackProperty(() => {
        const [lon, lat] = currentPosRef.current;
        return Cesium.Cartesian3.fromDegrees(lon, lat);
      }, false) as unknown as Cesium.PositionProperty,
      ellipse: new Cesium.EllipseGraphics({
        semiMajorAxis: new Cesium.CallbackProperty(
          () => 4.2 * currentScaleRef.current,
          false
        ) as unknown as Cesium.Property,
        semiMinorAxis: new Cesium.CallbackProperty(
          () => 4.2 * currentScaleRef.current,
          false
        ) as unknown as Cesium.Property,
        material: new Cesium.ColorMaterialProperty(
          new Cesium.CallbackProperty(() => {
            const s = currentScaleRef.current;
            // Shift ground ring tint from emerald (clean) to crimson (severe)
            if (s < 1.3) {
              return Cesium.Color.fromCssColorString('#10b981').withAlpha(0.38);
            }
            if (s < 2.3) {
              return Cesium.Color.fromCssColorString('#f59e0b').withAlpha(0.42);
            }
            return Cesium.Color.fromCssColorString('#ef4444').withAlpha(0.48);
          }, false)
        ),
        classificationType: Cesium.ClassificationType.TERRAIN,
        outline: false,
      }),
    });

    if (hasGlbModel) {
      // Optional custom glTF binary asset path
      ds.entities.add({
        id: 'trash-can-glb',
        position: new Cesium.CallbackProperty(() => {
          const [lon, lat] = currentPosRef.current;
          const h = getGroundHeight(lon, lat);
          return Cesium.Cartesian3.fromDegrees(lon, lat, h);
        }, false) as unknown as Cesium.PositionProperty,
        model: new Cesium.ModelGraphics({
          uri: TRASH_CAN_MODEL_URL,
          scale: new Cesium.CallbackProperty(
            () => currentScaleRef.current,
            false
          ) as unknown as Cesium.Property,
          heightReference: Cesium.HeightReference.CLAMP_TO_GROUND,
        }),
      });
    } else {
      // Procedural 3D trash can built with stacked Cesium CylinderGraphics
      // Base heights (in meters at 1.0x scale) stacked cleanly from ground z=0
      const parts: Array<{
        id: string;
        baseCenterZ: number;
        baseLength: number;
        baseBottomRadius: number;
        baseTopRadius: number;
        colorHex: string;
      }> = [
        {
          id: 'trash-can-body',
          baseCenterZ: 2.6,
          baseLength: 5.2,
          baseBottomRadius: 1.75,
          baseTopRadius: 2.25,
          colorHex: '#94a3b8',
        },
        {
          id: 'trash-can-rim',
          baseCenterZ: 5.35,
          baseLength: 0.45,
          baseBottomRadius: 2.45,
          baseTopRadius: 2.45,
          colorHex: '#334155',
        },
        {
          id: 'trash-can-lid',
          baseCenterZ: 5.95,
          baseLength: 0.85,
          baseBottomRadius: 2.35,
          baseTopRadius: 1.4,
          colorHex: '#cbd5e1',
        },
        {
          id: 'trash-can-handle',
          baseCenterZ: 6.55,
          baseLength: 0.45,
          baseBottomRadius: 0.55,
          baseTopRadius: 0.55,
          colorHex: '#1e293b',
        },
      ];

      for (const part of parts) {
        const baseColor = Cesium.Color.fromCssColorString(part.colorHex);
        ds.entities.add({
          id: part.id,
          position: new Cesium.CallbackProperty(() => {
            const [lon, lat] = currentPosRef.current;
            const groundH = getGroundHeight(lon, lat);
            const zOffset = part.baseCenterZ * currentScaleRef.current;
            return Cesium.Cartesian3.fromDegrees(lon, lat, groundH + zOffset);
          }, false) as unknown as Cesium.PositionProperty,
          cylinder: new Cesium.CylinderGraphics({
            length: new Cesium.CallbackProperty(
              () => part.baseLength * currentScaleRef.current,
              false
            ) as unknown as Cesium.Property,
            bottomRadius: new Cesium.CallbackProperty(
              () => part.baseBottomRadius * currentScaleRef.current,
              false
            ) as unknown as Cesium.Property,
            topRadius: new Cesium.CallbackProperty(
              () => part.baseTopRadius * currentScaleRef.current,
              false
            ) as unknown as Cesium.Property,
            material:
              part.id === 'trash-can-rim'
                ? new Cesium.ColorMaterialProperty(
                    new Cesium.CallbackProperty(() => {
                      const s = currentScaleRef.current;
                      if (s < 1.3) return Cesium.Color.fromCssColorString('#10b981');
                      if (s < 2.3) return Cesium.Color.fromCssColorString('#f59e0b');
                      return Cesium.Color.fromCssColorString('#ef4444');
                    }, false)
                  )
                : baseColor,
            outline: true,
            outlineColor: Cesium.Color.fromCssColorString('#0f172a').withAlpha(
              0.45
            ),
            slices: 24,
          }),
        });
      }

      // Overflowing 3D trash bags that appear on top of the bin when severity is Heavy/Severe
      const overflowBags: Array<{
        id: string;
        dxDeg: number;
        dyDeg: number;
        zBase: number;
        radii: [number, number, number];
        colorHex: string;
      }> = [
        {
          id: 'trash-overflow-1',
          dxDeg: 0.000009,
          dyDeg: 0.000005,
          zBase: 6.3,
          radii: [1.3, 1.1, 1.0],
          colorHex: '#fca5a5',
        },
        {
          id: 'trash-overflow-2',
          dxDeg: -0.000008,
          dyDeg: -0.000006,
          zBase: 6.45,
          radii: [1.15, 1.25, 0.95],
          colorHex: '#fdba74',
        },
        {
          id: 'trash-overflow-3',
          dxDeg: 0.0,
          dyDeg: 0.0,
          zBase: 7.05,
          radii: [1.1, 1.1, 1.05],
          colorHex: '#ef4444',
        },
      ];

      for (const bag of overflowBags) {
        ds.entities.add({
          id: bag.id,
          position: new Cesium.CallbackProperty(() => {
            const [lon, lat] = currentPosRef.current;
            const groundH = getGroundHeight(lon, lat);
            const s = currentScaleRef.current;
            return Cesium.Cartesian3.fromDegrees(
              lon + bag.dxDeg * s,
              lat + bag.dyDeg * s,
              groundH + bag.zBase * s
            );
          }, false) as unknown as Cesium.PositionProperty,
          ellipsoid: new Cesium.EllipsoidGraphics({
            show: new Cesium.CallbackProperty(
              () => currentScaleRef.current >= 2.0,
              false
            ) as unknown as Cesium.Property,
            radii: new Cesium.CallbackProperty(() => {
              const s = currentScaleRef.current;
              return new Cesium.Cartesian3(
                bag.radii[0] * s,
                bag.radii[1] * s,
                bag.radii[2] * s
              );
            }, false) as unknown as Cesium.Property,
            material: Cesium.Color.fromCssColorString(bag.colorHex),
            outline: true,
            outlineColor: Cesium.Color.fromCssColorString('#450a0a').withAlpha(
              0.6
            ),
          }),
        });
      }
    }

    return () => {
      if (!viewer.isDestroyed()) {
        viewer.dataSources.remove(ds, true);
      }
    };
  }, [hasGlbModel, viewer]);

  return null;
}
