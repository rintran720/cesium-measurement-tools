import React, { useMemo } from "react";
import {
  Entity,
  PolygonGraphics,
  LabelGraphics,
  PolylineGraphics,
  PointGraphics,
} from "resium";
import * as Cesium from "cesium";
import { useMeasurement } from "../hooks/useMeasurement";
import { useMeasurementContext } from "./MeasurementContext";
import { HoverMarker } from "./HoverMarker";
import { calculateTurfArea, getPolygonInnerPoint } from "../utils/measureMath";
import { generateMeasurementId } from "../utils/measurementId";
import { MEASUREMENT_CONFIG } from "../constants/measure";

export const AreaTool: React.FC<{ viewer?: Cesium.Viewer }> = ({ viewer }) => {
  const { addHistory, setMode } = useMeasurementContext();

  const { activePoints, mousePosition, isDrawing } = useMeasurement(
    viewer,
    (finalPoints) => {
      if (finalPoints.length < 3) {
        setMode("NONE");
        return;
      }

      const area = calculateTurfArea(finalPoints);
      addHistory({
        id: generateMeasurementId(),
        type: "AREA",
        points: [...finalPoints],
        result:
          area > 1000000
            ? `${(area / 1000000).toFixed(2)} km²`
            : `${area.toFixed(2)} m²`,
      });
      setMode("NONE");
    },
  );

  const displayPoints = useMemo(() => {
    return isDrawing && mousePosition
      ? [...activePoints, mousePosition]
      : activePoints;
  }, [activePoints, mousePosition, isDrawing]);

  // Temporary label position for area
  const labelPos = useMemo(() => {
    if (displayPoints.length < 3) return undefined;
    return getPolygonInnerPoint(displayPoints);
  }, [displayPoints]);

  const hierarchy = useMemo(() => {
    return new Cesium.CallbackProperty(() => {
      if (displayPoints.length < 3) return undefined;
      return new Cesium.PolygonHierarchy(displayPoints);
    }, false);
  }, [displayPoints]);

  const config = MEASUREMENT_CONFIG.AREA;

  const areaText = useMemo(() => {
    const area = calculateTurfArea(displayPoints);
    return area > 1000000
      ? `${(area / 1000000).toFixed(2)} km²`
      : `${area.toFixed(2)} m²`;
  }, [displayPoints]);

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
      {/* 1. Display the area polygon */}
      <Entity>
        <PolygonGraphics
          hierarchy={hierarchy}
          perPositionHeight={true}
          material={config.color.withAlpha(0.3)}
          outline={false}
        />
      </Entity>

      {/* 2. Display the area outline */}
      <Entity>
        <PolylineGraphics
          positions={new Cesium.CallbackProperty(() => displayPoints, false)}
          width={config.width}
          material={config.color}
          depthFailMaterial={config.depthFailMaterial}
        />
      </Entity>

      {/* 3. Display the area label */}
      {labelPos && (
        <Entity position={labelPos}>
          <LabelGraphics
            text={areaText}
            font={config.labelFont}
            fillColor={config.labelColor}
            showBackground
            backgroundColor={config.labelBackgroundColor}
            horizontalOrigin={Cesium.HorizontalOrigin.CENTER}
            verticalOrigin={Cesium.VerticalOrigin.CENTER}
            disableDepthTestDistance={Number.POSITIVE_INFINITY}
          />
        </Entity>
      )}

      {/* 4. Anchor points */}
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
      {/* <MeasurementAnchors points={activePoints} /> */}
    </>
  );
};
