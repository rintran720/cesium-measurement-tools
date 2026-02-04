import React, { useMemo } from "react";
import { Entity, PolygonGraphics, LabelGraphics } from "resium";
import * as Cesium from "cesium";
import { useMeasurement } from "../hooks/useMeasurement";
import { useMeasurementContext } from "./MeasurementContext";
import { MeasurementAnchors } from "./MeasurementAnchors";
import { HoverMarker } from "./HoverMarker";
import { calculateTurfArea, getPolygonInnerPoint } from "../utils/measureMath"; // Giả định hàm tính diện tích bạn đã có

export const AreaTool: React.FC<{ viewer?: Cesium.Viewer }> = ({ viewer }) => {
  const { addHistory } = useMeasurementContext();

  const { activePoints, mousePosition, isDrawing } = useMeasurement(
    viewer,
    () => {
      if (activePoints.length < 3) return;

      const area = calculateTurfArea(activePoints);
      addHistory({
        id: Date.now().toString(),
        type: "AREA",
        points: [...activePoints],
        result:
          area > 1000000
            ? `${(area / 1000000).toFixed(2)} km²`
            : `${area.toFixed(2)} m²`,
      });
    }
  );

  const hierarchy = useMemo(() => {
    return new Cesium.CallbackProperty(() => {
      const pts =
        isDrawing && mousePosition
          ? [...activePoints, mousePosition]
          : activePoints;
      if (pts.length < 3) return undefined;
      return new Cesium.PolygonHierarchy(pts);
    }, false);
  }, [activePoints, mousePosition, isDrawing]);

  const labelPos = useMemo(() => {
    const pts =
      isDrawing && mousePosition
        ? [...activePoints, mousePosition]
        : activePoints;
    if (pts.length < 3) return undefined;
    return getPolygonInnerPoint(pts);
  }, [activePoints, mousePosition, isDrawing]);

  const areaText = useMemo(() => {
    const area = calculateTurfArea(activePoints);
    return area > 1000000
      ? `${(area / 1000000).toFixed(2)} km²`
      : `${area.toFixed(2)} m²`;
  }, [activePoints]);

  return (
    <>
      <HoverMarker position={mousePosition} />
      <Entity>
        <PolygonGraphics
          hierarchy={hierarchy}
          material={Cesium.Color.AQUA.withAlpha(0.3)}
          outline={true}
          outlineColor={Cesium.Color.AQUA}
        />
      </Entity>

      <Entity position={labelPos}>
        <LabelGraphics
          text={areaText}
          font="bold 12pt sans-serif"
          fillColor={Cesium.Color.WHITE}
          horizontalOrigin={Cesium.HorizontalOrigin.CENTER}
          verticalOrigin={Cesium.VerticalOrigin.CENTER}
          showBackground
          backgroundColor={Cesium.Color.BLUE.withAlpha(0.7)}
          disableDepthTestDistance={Number.POSITIVE_INFINITY}
        />
      </Entity>

      <MeasurementAnchors points={activePoints} />
    </>
  );
};
