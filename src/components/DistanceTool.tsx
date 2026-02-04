import React, { useMemo } from "react";
import { Entity, PolylineGraphics, LabelGraphics, PointGraphics } from "resium";
import * as Cesium from "cesium";
import { useMeasurement } from "../hooks/useMeasurement";
import { useMeasurementContext } from "./MeasurementContext";
import { HoverMarker } from "./HoverMarker";
import { calculateTurfDistance } from "../utils/measureMath";
import { MEASUREMENT_CONFIG } from "../common/constants/measure";

export const DistanceTool: React.FC<{ viewer?: Cesium.Viewer }> = ({
  viewer,
}) => {
  const { addHistory, setMode } = useMeasurementContext();
  const config = MEASUREMENT_CONFIG.DISTANCE;

  const { activePoints, mousePosition, isDrawing } = useMeasurement(
    viewer,
    (finalPoints) => {
      if (finalPoints.length < 2) {
        setMode("NONE");
        return;
      }
      const totalDist = calculateTurfDistance(finalPoints);
      addHistory({
        id: Date.now().toString(),
        type: "DISTANCE",
        points: [...finalPoints],
        result:
          totalDist > 1000
            ? `${(totalDist / 1000).toFixed(2)} km`
            : `${totalDist.toFixed(2)} m`,
      });
      setMode("NONE");
    }
  );

  const displayPoints = useMemo(() => {
    return isDrawing && mousePosition
      ? [...activePoints, mousePosition]
      : activePoints;
  }, [activePoints, mousePosition, isDrawing]);

  // --- CALCULATE THE LABELS FOR EACH SEGMENT ---
  const segments = useMemo(() => {
    const lines = [];
    for (let i = 0; i < displayPoints.length - 1; i++) {
      const p1 = displayPoints[i];
      const p2 = displayPoints[i + 1];

      // Calculate the middle point to place the label
      const midPoint = Cesium.Cartesian3.lerp(
        p1,
        p2,
        0.5,
        new Cesium.Cartesian3()
      );

      // Calculate the distance between the two points (using Cartesian3.distance for realtime short segments)
      const dist = Cesium.Cartesian3.distance(p1, p2);

      lines.push({
        position: midPoint,
        text:
          dist > 1000
            ? `${(dist / 1000).toFixed(2)} km`
            : `${dist.toFixed(2)} m`,
      });
    }
    return lines;
  }, [displayPoints]);

  return (
    <>
      <HoverMarker position={mousePosition} type="DISTANCE" />

      {/* 1. Display the line connecting the points */}
      <Entity>
        <PolylineGraphics
          positions={new Cesium.CallbackProperty(() => displayPoints, false)}
          width={config.width}
          material={config.color}
          depthFailMaterial={config.depthFailMaterial}
        />
      </Entity>

      {/* 2. Display the point at each clicked vertex */}
      {activePoints.map((p, index) => (
        <Entity key={`anchor-${index}`} position={p}>
          <PointGraphics
            pixelSize={8}
            color={config.color}
            outlineWidth={2}
            disableDepthTestDistance={Number.POSITIVE_INFINITY}
          />
        </Entity>
      ))}

      {/* 3. Display the label for each segment */}
      {segments.map((seg, index) => (
        <Entity key={`seg-label-${index}`} position={seg.position}>
          <LabelGraphics
            text={seg.text}
            font="10pt sans-serif"
            fillColor={config.labelColor}
            showBackground
            backgroundColor={config.labelBackgroundColor}
            horizontalOrigin={Cesium.HorizontalOrigin.CENTER}
            verticalOrigin={Cesium.VerticalOrigin.CENTER}
            disableDepthTestDistance={Number.POSITIVE_INFINITY}
          />
        </Entity>
      ))}

      {/* 4. Display the total distance label at the mouse position (when drawing) */}
      {isDrawing && mousePosition && activePoints.length > 0 && (
        <Entity position={mousePosition}>
          <LabelGraphics
            text={calculateTurfDistance(displayPoints).toFixed(2) + " m"}
            font={config.labelFont}
            showBackground
            backgroundColor={config.labelBackgroundColor}
            pixelOffset={new Cesium.Cartesian2(0, -20)}
            disableDepthTestDistance={Number.POSITIVE_INFINITY}
          />
        </Entity>
      )}
    </>
  );
};
