import { useEffect, useRef } from 'react';
import * as Cesium from 'cesium';
import { useAppStore } from '../../store/useAppStore';
import { getTractPovertyHexColor } from '../../services/spatialJoin';
import { createTractBadgeDataUrl } from '../../services/iconFactory';
import type { EnrichedCensusTract } from '../../types/spatial';

interface TractLayerProps {
  viewer: Cesium.Viewer;
  tracts: EnrichedCensusTract[];
}

/**
 * Renders US Census Tract polygons as ground-clamped translucent shading
 * (`ClassificationType.TERRAIN`, alpha 0.30) plus crisp tract borders and
 * exaggerated socioeconomic centroid badges showing Median Income & Poverty %.
 */
export function TractLayer({ viewer, tracts }: TractLayerProps) {
  const dataSourceRef = useRef<Cesium.CustomDataSource | null>(null);
  const visible = useAppStore((s) => s.layers.censusTracts);

  // Create and attach a dedicated CustomDataSource once for this Viewer
  useEffect(() => {
    const ds = new Cesium.CustomDataSource('census-tracts');
    dataSourceRef.current = ds;
    void viewer.dataSources.add(ds);

    return () => {
      if (!viewer.isDestroyed()) {
        viewer.dataSources.remove(ds, true);
      }
      dataSourceRef.current = null;
    };
  }, [viewer]);

  // Populate ground-clamped polygons, borders, and socioeconomic badges
  useEffect(() => {
    const ds = dataSourceRef.current;
    if (!ds) return;

    ds.entities.suspendEvents();
    ds.entities.removeAll();

    const badgeScaleByDistance = new Cesium.NearFarScalar(350, 0.95, 3500, 0.52);

    for (const tract of tracts) {
      if (tract.rings.length === 0) continue;
      if (ds.entities.getById(`census-tract-${tract.geoid}`)) continue;

      const outerFlat = tract.rings[0].flatMap(([lon, lat]) => [lon, lat]);
      const outerPositions = Cesium.Cartesian3.fromDegreesArray(outerFlat);

      const holes = tract.rings.slice(1).map((holeRing) => {
        const holeFlat = holeRing.flatMap(([lon, lat]) => [lon, lat]);
        return new Cesium.PolygonHierarchy(
          Cesium.Cartesian3.fromDegreesArray(holeFlat)
        );
      });

      const povertyRate = tract.demographics?.povertyRate ?? null;
      const medianIncome = tract.demographics?.medianIncome ?? null;

      const hex = getTractPovertyHexColor(povertyRate);
      const fillColor = Cesium.Color.fromCssColorString(hex).withAlpha(0.3);

      // Translucent tract carpet
      ds.entities.add({
        id: `census-tract-${tract.geoid}`,
        name: tract.name,
        polygon: new Cesium.PolygonGraphics({
          hierarchy: new Cesium.PolygonHierarchy(outerPositions, holes),
          material: fillColor,
          classificationType: Cesium.ClassificationType.TERRAIN,
          outline: false,
        }),
      });

      // Ground-clamped tract boundary line so tract divisions are unmistakable
      ds.entities.add({
        id: `census-tract-border-${tract.geoid}`,
        polyline: new Cesium.PolylineGraphics({
          positions: outerPositions,
          width: 2,
          clampToGround: true,
          material: Cesium.Color.fromCssColorString(hex).withAlpha(0.65),
        }),
      });

      // Exaggerated socioeconomic badge at tract centroid
      const badgeUrl = createTractBadgeDataUrl(
        tract.name,
        medianIncome,
        povertyRate
      );
      const povertyScaleBoost =
        povertyRate !== null
          ? 0.55 + Math.min(1, povertyRate / 45) * 0.35
          : 0.55;

      ds.entities.add({
        id: `census-tract-badge-${tract.geoid}`,
        name: `${tract.name} Socioeconomic Badge`,
        position: Cesium.Cartesian3.fromDegrees(
          tract.centroid[0],
          tract.centroid[1],
          28
        ),
        billboard: new Cesium.BillboardGraphics({
          image: badgeUrl,
          scale: povertyScaleBoost,
          scaleByDistance: badgeScaleByDistance,
          verticalOrigin: Cesium.VerticalOrigin.CENTER,
          disableDepthTestDistance: Number.POSITIVE_INFINITY,
        }),
      });
    }

    ds.entities.resumeEvents();
  }, [tracts]);

  // Toggle visibility without rebuilding geometries
  useEffect(() => {
    if (dataSourceRef.current) {
      dataSourceRef.current.show = visible;
    }
  }, [visible]);

  return null;
}
