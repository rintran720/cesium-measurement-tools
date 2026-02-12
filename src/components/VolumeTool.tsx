import React, { useState, useMemo } from "react";
import { Entity, PolygonGraphics, PointGraphics } from "resium";
import * as Cesium from "cesium";
import { useMeasurement } from "../hooks/useMeasurement";
import {
  useMeasurementContext,
  type VolumeRenderConfig,
} from "./MeasurementContext";
import { MEASUREMENT_CONFIG } from "../constants/measure";
import { getPolygonInnerPoint } from "../utils/measureMath";
import { generateMeasurementId } from "../utils/measurementId";
import { VolumeVisualizePanel } from "./VolumeVisualizePanel";
import { HoverMarker } from "./HoverMarker";

export const VolumeTool: React.FC<{ viewer: Cesium.Viewer }> = ({ viewer }) => {
  const {
    addHistory,
    updateHistory,
    setMode,
    setSelectedMeasurementId,
  } = useMeasurementContext();
  const [showPanel, setShowPanel] = useState(false);
  const [finalPoints, setFinalPoints] = useState<Cesium.Cartesian3[]>([]);
  /** Id for this volume session; used for history and to hide only this volume when previewing */
  const [volumeId, setVolumeId] = useState<string | null>(null);
  const config = MEASUREMENT_CONFIG.VOLUME;

  const { activePoints, mousePosition, isDrawing, reset } = useMeasurement(
    viewer,
    (points) => {
      if (points.length >= 3) {
        setFinalPoints(points);
        setVolumeId(generateMeasurementId());
        setShowPanel(true);
      } else {
        setMode("NONE");
      }
    },
  );

  const handleRenderComplete = (
    volume: number,
    renderConfig: VolumeRenderConfig,
  ) => {
    const result = `${volume.toFixed(2)} m³`;
    let centerPos = getPolygonInnerPoint(finalPoints);
    if (finalPoints.length > 0) {
      const cartographics = finalPoints.map((p: Cesium.Cartesian3) =>
        Cesium.Cartographic.fromCartesian(p),
      );
      const heights = cartographics.map((c: Cesium.Cartographic) => c.height);
      const minH = Math.min(...heights);
      const maxH = Math.max(...heights);
      let avgH = (minH + maxH) / 2;
      if (renderConfig?.zOffset) avgH += renderConfig.zOffset;
      const centerCart = Cesium.Cartographic.fromCartesian(centerPos);
      centerPos = Cesium.Cartesian3.fromRadians(
        centerCart.longitude,
        centerCart.latitude,
        avgH,
      );
    }
    const id = volumeId ?? generateMeasurementId();
    addHistory({
      id,
      type: "VOLUME",
      points: [...finalPoints],
      result,
      renderConfig: renderConfig,
    });
    setSelectedMeasurementId(id);
    setMode("NONE");
    console.log("Volume saved to history");
  };

  const handleClosePanel = () => {
    setShowPanel(false);
    setVolumeId(null);
    setMode("NONE");
    reset();
  };

  const hierarchy = useMemo(() => {
    if (showPanel && finalPoints.length >= 3) {
      return new Cesium.PolygonHierarchy(finalPoints);
    }
    const pts =
      isDrawing && mousePosition
        ? [...activePoints, mousePosition]
        : activePoints;
    if (pts.length < 3) return undefined;

    return new Cesium.PolygonHierarchy(pts);
  }, [activePoints, mousePosition, isDrawing, showPanel, finalPoints]);
  const displayPoints = showPanel ? finalPoints : activePoints;

  return (
    <>
      <HoverMarker
        position={mousePosition}
        pointConfig={{
          pixelSize: config.pointSize,
          color: config.color,
          outlineWidth: config.pointOutlineWidth,
        }}
      />
      {hierarchy && (
        <Entity>
          <PolygonGraphics
            hierarchy={hierarchy}
            material={config.color.withAlpha(showPanel ? 0.15 : 0.3)}
            perPositionHeight={true}
            outline={true}
            outlineColor={config.color}
          />
        </Entity>
      )}

      {/* Anchor points */}
      {displayPoints.map((p, i) => (
        <Entity key={`pt-${i}`} position={p}>
          <PointGraphics
            pixelSize={config.pointSize}
            color={config.color}
            outlineWidth={config.pointOutlineWidth}
            disableDepthTestDistance={Number.POSITIVE_INFINITY}
          />
        </Entity>
      ))}

      {/* Volume visualize panel */}
      {showPanel && volumeId && (
        <VolumeVisualizePanel
          viewer={viewer}
          points={finalPoints}
          volumeId={volumeId}
          onRenderComplete={handleRenderComplete}
          onClose={handleClosePanel}
          onPreviewConfig={(config) =>
            updateHistory(volumeId, { renderConfig: config })
          }
        />
      )}
    </>
  );
};
