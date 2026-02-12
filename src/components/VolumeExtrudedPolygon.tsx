import React, { useEffect, useState, useRef } from "react";
import { Entity, PolygonGraphics } from "resium";
import * as Cesium from "cesium";
import * as turf from "@turf/turf";
import type { VolumeRenderConfig } from "./MeasurementContext";
import { MEASUREMENT_CONFIG } from "../constants/measure";
import {
  loadElevationRaster,
  sampleHeightsFromRaster,
} from "../utils/elevationRaster";

interface VolumeExtrudedPolygonProps {
  viewer: Cesium.Viewer;
  points: Cesium.Cartesian3[];
  config: VolumeRenderConfig;
  onCalculationComplete?: (volume: number, area: number) => void;
}

export const VolumeExtrudedPolygon: React.FC<VolumeExtrudedPolygonProps> = ({
  viewer,
  points,
  config,
  onCalculationComplete,
}) => {
  const [clampedPositions, setClampedPositions] = useState<
    Cesium.Cartesian3[] | null
  >(null);
  const [minHeight, setMinHeight] = useState<number>(0);
  const isMountedRef = useRef(true);
  const onCompleteRef = useRef(onCalculationComplete);

  useEffect(() => {
    onCompleteRef.current = onCalculationComplete;
  }, [onCalculationComplete]);

  useEffect(() => {
    isMountedRef.current = true;

    const computeExtruded = async () => {
      if (!points || points.length < 3) {
        onCompleteRef.current?.(0, 0);
        return;
      }

      try {
        console.time("VolumeExtrudedPolygon");
        console.log("[VolumeExtrudedPolygon] Start:", { points: points.length });

        const coords = points.map((p) => {
          const c = Cesium.Cartographic.fromCartesian(p);
          return [
            Cesium.Math.toDegrees(c.longitude),
            Cesium.Math.toDegrees(c.latitude),
          ];
        });

        // Convex hull = boundary for volume (from lowest vertex upward)
        const pointFeatures = turf.featureCollection(
          coords.map((c) => turf.point(c))
        );
        const convexHullPolygon = turf.convex(pointFeatures);
        const ringCoords = convexHullPolygon
          ? convexHullPolygon.geometry.coordinates[0]
          : [...coords, coords[0]];
        const polygonArea = turf.area(turf.polygon([ringCoords]));

        // Sample heights at hull polygon vertices
        const pointsCarto = ringCoords.slice(0, -1).map((c: number[]) =>
          Cesium.Cartographic.fromDegrees(c[0], c[1])
        );
        const hullCartesians = pointsCarto.map((c) =>
          Cesium.Cartographic.toCartesian(c, viewer.scene.globe.ellipsoid)
        );

        let clamped: (Cesium.Cartesian3 | undefined)[];

        if (config.elevationRasterUrl) {
          console.log("[VolumeExtrudedPolygon] Using elevation raster");
          const raster = await loadElevationRaster(config.elevationRasterUrl);
          clamped = sampleHeightsFromRaster(
            raster,
            pointsCarto,
            viewer.scene.globe.ellipsoid
          );
        } else {
          console.log("[VolumeExtrudedPolygon] Using Cesium clampToHeight");
          clamped = await viewer.scene.clampToHeightMostDetailed(hullCartesians);
        }

        if (!isMountedRef.current) {
          onCompleteRef.current?.(0, polygonArea);
          return;
        }

        const heights = clamped
          .filter(Cesium.defined)
          .map((p) => Cesium.Cartographic.fromCartesian(p!).height);
        const baseHeight = Math.min(...points.map((p) =>
          Cesium.Cartographic.fromCartesian(p).height
        ));
        const avgH =
          heights.length > 0
            ? heights.reduce((a, b) => a + b, 0) / heights.length
            : 0;

        const volumeApprox = polygonArea * Math.max(0, avgH - baseHeight);

        const validClamped = clamped.filter(Cesium.defined) as Cesium.Cartesian3[];
        setClampedPositions(validClamped.length >= 3 ? validClamped : []);
        setMinHeight(baseHeight);

        console.timeEnd("VolumeExtrudedPolygon");
        console.log("[VolumeExtrudedPolygon] Done:", {
          clampedCount: clamped.filter(Cesium.defined).length,
          volume: volumeApprox.toFixed(2),
          baseHeight: baseHeight.toFixed(2),
          avgH: avgH.toFixed(2),
        });

        onCompleteRef.current?.(volumeApprox, polygonArea);
      } catch (err) {
        console.error("Volume extruded polygon error", err);
        onCompleteRef.current?.(0, 0);
      }
    };

    computeExtruded();

    return () => {
      isMountedRef.current = false;
    };
  }, [points, viewer, config.elevationRasterUrl]);

  if (!clampedPositions || clampedPositions.length < 3) return null;

  const { zOffset, colorMode } = config;
  const configColor = MEASUREMENT_CONFIG.VOLUME.color;

  let positions = clampedPositions;
  if (Math.abs(zOffset) > 0.01) {
    const surfaceNormal = new Cesium.Cartesian3();
    const offsetVector = new Cesium.Cartesian3();
    positions = clampedPositions.map((pos) => {
      Cesium.Ellipsoid.WGS84.geodeticSurfaceNormal(pos, surfaceNormal);
      Cesium.Cartesian3.multiplyByScalar(surfaceNormal, zOffset, offsetVector);
      return Cesium.Cartesian3.add(pos, offsetVector, new Cesium.Cartesian3());
    });
  }

  const baseHeight = minHeight + (Math.abs(zOffset) > 0.01 ? zOffset : 0);
  const material =
    colorMode === "height"
      ? Cesium.Color.fromHsl(0.55, 1, 0.5).withAlpha(0.6)
      : configColor.withAlpha(0.6);

  return (
    <Entity>
      <PolygonGraphics
        hierarchy={new Cesium.PolygonHierarchy(positions)}
        extrudedHeight={baseHeight}
        perPositionHeight={true}
        material={material}
        outline={true}
        outlineColor={configColor}
        outlineWidth={2}
      />
    </Entity>
  );
};
