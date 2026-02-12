import React, { useMemo, useEffect } from "react";
import { Entity, PolylineGraphics, LabelGraphics } from "resium";
import * as Cesium from "cesium";
import { useMeasurement } from "../hooks/useMeasurement";
import { useMeasurementContext } from "./MeasurementContext";
import { calculateHeightData } from "../utils/measureMath";
import { generateMeasurementId } from "../utils/measurementId";
import { MEASUREMENT_CONFIG } from "../constants/measure";
import { HoverMarker } from "./HoverMarker";

export const HeightTool: React.FC<{ viewer?: Cesium.Viewer }> = ({
  viewer,
}) => {
  const { addHistory, setMode } = useMeasurementContext();
  const { activePoints, mousePosition, reset } = useMeasurement(
    viewer,
    () => {}
  );

  useEffect(() => {
    if (activePoints.length === 2) {
      const data = calculateHeightData(activePoints[0], activePoints[1]);
      addHistory({
        id: generateMeasurementId(),
        type: "HEIGHT",
        points: [...activePoints],
        result: `H: ${data.height.toFixed(2)}m, S: ${data.slopeDeg.toFixed(
          1
        )}°`,
      });
      setMode("NONE");
      reset();
    }
  }, [activePoints, addHistory, setMode, reset]);

  // Real-time geometric data
  const geo = useMemo(() => {
    const p1 = activePoints[0];
    const p2 = mousePosition;
    if (!p1 || !p2) return null;
    return calculateHeightData(p1, p2);
  }, [activePoints, mousePosition]);

  const config = MEASUREMENT_CONFIG.HEIGHT;

  return (
    <>
      {/* Move outside to always show when hovering, use config color for consistency */}
      <HoverMarker
        position={mousePosition}
        pointConfig={{
          pixelSize: config.pointSize,
          color: config.color,
          outlineWidth: config.pointOutlineWidth,
        }}
      />

      {geo && (
        <>
          {/* 1. Display the hypotenuse */}
          <Entity>
            <PolylineGraphics
              positions={
                new Cesium.CallbackProperty(
                  () => [geo.highPoint, geo.floorPoint],
                  false
                )
              }
              width={config.width}
              material={config.color.withAlpha(0.4)}
              depthFailMaterial={config.depthFailMaterial}
            />
          </Entity>

          {/* 2. Display the vertical height */}
          <Entity>
            <PolylineGraphics
              positions={
                new Cesium.CallbackProperty(
                  () => [geo.highPoint, geo.projectedPoint],
                  false
                )
              }
              width={config.width}
              material={config.color}
              depthFailMaterial={config.depthFailMaterial}
            />
          </Entity>

          {/* 3. Display the base line */}
          <Entity>
            <PolylineGraphics
              positions={
                new Cesium.CallbackProperty(
                  () => [geo.projectedPoint, geo.floorPoint],
                  false
                )
              }
              width={2}
              material={config.color.withAlpha(0.5)}
              depthFailMaterial={config.depthFailMaterial}
            />
          </Entity>

          {/* 4. Display the height label */}
          <Entity
            position={Cesium.Cartesian3.lerp(
              geo.highPoint,
              geo.projectedPoint,
              0.5,
              new Cesium.Cartesian3()
            )}
          >
            <LabelGraphics
              text={`${geo.height.toFixed(2)} m`}
              font={config.labelFont}
              showBackground
              backgroundColor={config.labelBackgroundColor}
              horizontalOrigin={Cesium.HorizontalOrigin.CENTER}
              verticalOrigin={Cesium.VerticalOrigin.CENTER}
              disableDepthTestDistance={Number.POSITIVE_INFINITY}
            />
          </Entity>

          {/* 5. Display the slope label */}
          <Entity position={geo.floorPoint}>
            <LabelGraphics
              text={`S: ${geo.slopeDeg.toFixed(1)}°`}
              font={config.labelFont}
              showBackground
              backgroundColor={config.labelBackgroundColor}
              horizontalOrigin={Cesium.HorizontalOrigin.CENTER}
              verticalOrigin={Cesium.VerticalOrigin.TOP}
              pixelOffset={new Cesium.Cartesian2(0, 15)}
              disableDepthTestDistance={Number.POSITIVE_INFINITY}
            />
          </Entity>
        </>
      )}
    </>
  );
};
