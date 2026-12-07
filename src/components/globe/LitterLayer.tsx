import { useEffect, useRef } from 'react';
import * as Cesium from 'cesium';
import { useAppStore } from '../../store/useAppStore';
import { getLitterHexColor } from '../../services/spatialJoin';
import {
  getLitterIconScale,
  getLitterTier,
  getLitterTierIconDataUrl,
} from '../../services/iconFactory';
import type { LitterBlock } from '../../types/spatial';

interface LitterLayerProps {
  viewer: Cesium.Viewer;
  blocks: LitterBlock[];
}

/**
 * Renders City of Philadelphia Litter Index street block polylines clamped to ground,
 * exaggerated severity icons at block midpoints so clean vs. severe corridors stand
 * out immediately, and a bright cyan glow highlight around the selected block.
 */
export function LitterLayer({ viewer, blocks }: LitterLayerProps) {
  const dataSourceRef = useRef<Cesium.CustomDataSource | null>(null);
  const highlightEntityRef = useRef<Cesium.Entity | null>(null);

  const visible = useAppStore((s) => s.layers.litterLines);
  const selectedBlock = useAppStore((s) => s.selection?.block ?? null);

  // Create a dedicated CustomDataSource for all street blocks & icons
  useEffect(() => {
    const ds = new Cesium.CustomDataSource('litter-blocks');
    dataSourceRef.current = ds;
    void viewer.dataSources.add(ds);

    return () => {
      if (!viewer.isDestroyed()) {
        viewer.dataSources.remove(ds, true);
      }
      dataSourceRef.current = null;
      highlightEntityRef.current = null;
    };
  }, [viewer]);

  // Batch-populate ground-clamped polylines and exaggerated severity icons
  useEffect(() => {
    const ds = dataSourceRef.current;
    if (!ds) return;

    ds.entities.suspendEvents();
    ds.entities.removeAll();
    highlightEntityRef.current = null;

    // Spatial thinning for icons: keep every severe/clean extreme or ~1 icon per ~35m
    // so icons accentuate the divide clearly without overlapping into clutter.
    const iconScaleByDistance = new Cesium.NearFarScalar(220, 1.15, 2600, 0.55);

    for (let i = 0; i < blocks.length; i++) {
      const block = blocks[i];
      if (block.coordinates.length < 2) continue;

      const blockEntityId = `litter-block-${block.id}`;
      if (ds.entities.getById(blockEntityId)) continue;

      const flatCoords = block.coordinates.flatMap(([lon, lat]) => [lon, lat]);
      const positions = Cesium.Cartesian3.fromDegreesArray(flatCoords);
      const color = Cesium.Color.fromCssColorString(
        getLitterHexColor(block.score)
      );
      const tier = getLitterTier(block.score);

      // Make severe/heavy lines noticeably thicker than clean lines
      const lineWidth =
        tier === 'severe' ? 7 : tier === 'moderate' ? 6 : 4.5;

      ds.entities.add({
        id: blockEntityId,
        name: block.streetName,
        polyline: new Cesium.PolylineGraphics({
          positions,
          width: lineWidth,
          clampToGround: true,
          material: color,
        }),
      });

      // Render exaggerated litter icon on every 2nd block (and all severe/clean extremes)
      // to keep high-altitude overview super readable while every block remains clickable.
      const showIcon =
        tier === 'severe' || tier === 'clean' || i % 2 === 0;
      const iconEntityId = `litter-icon-${block.id}`;

      if (showIcon && !ds.entities.getById(iconEntityId)) {
        const iconUrl = getLitterTierIconDataUrl(tier);
        const iconScale = getLitterIconScale(block);

        ds.entities.add({
          id: iconEntityId,
          name: `${block.streetName} (${block.score.toFixed(2)})`,
          position: Cesium.Cartesian3.fromDegrees(
            block.midpoint[0],
            block.midpoint[1],
            tier === 'severe' ? 8 : tier === 'moderate' ? 5 : 2
          ),
          billboard: new Cesium.BillboardGraphics({
            image: iconUrl,
            scale: iconScale,
            scaleByDistance: iconScaleByDistance,
            verticalOrigin: Cesium.VerticalOrigin.BOTTOM,
            disableDepthTestDistance: Number.POSITIVE_INFINITY,
          }),
        });
      }
    }

    ds.entities.resumeEvents();
  }, [blocks]);

  // Update bright cyan/white outline glow when a street block is selected
  useEffect(() => {
    const ds = dataSourceRef.current;
    if (!ds) return;

    if (highlightEntityRef.current) {
      ds.entities.remove(highlightEntityRef.current);
      highlightEntityRef.current = null;
    }

    if (!selectedBlock || selectedBlock.coordinates.length < 2) return;

    const flatCoords = selectedBlock.coordinates.flatMap(([lon, lat]) => [
      lon,
      lat,
    ]);
    const positions = Cesium.Cartesian3.fromDegreesArray(flatCoords);

    highlightEntityRef.current = ds.entities.add({
      id: 'selected-block-glow',
      polyline: new Cesium.PolylineGraphics({
        positions,
        width: 14,
        clampToGround: true,
        material: new Cesium.PolylineGlowMaterialProperty({
          glowPower: 0.45,
          taperPower: 1.0,
          color: Cesium.Color.fromCssColorString('#67e8f9'),
        }),
      }),
    });
  }, [selectedBlock]);

  // Toggle visibility without recreating entities
  useEffect(() => {
    if (dataSourceRef.current) {
      dataSourceRef.current.show = visible;
    }
  }, [visible]);

  return null;
}
