import React, { useMemo } from "react";
import { Entity, PolygonGraphics, LabelGraphics } from "resium";
import * as Cesium from "cesium";
import { useMeasurement } from "../hooks/useMeasurement";
import { useMeasurementContext } from "./MeasurementContext";
import { MeasurementAnchors } from "./MeasurementAnchors";
import { HoverMarker } from "./HoverMarker";
import { calculateTurfArea, getPolygonInnerPoint } from "../utils/measureMath";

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
        id: Date.now().toString(),
        type: "AREA",
        points: [...finalPoints],
        result:
          area > 1000000
            ? `${(area / 1000000).toFixed(2)} km²`
            : `${area.toFixed(2)} m²`,
      });
      setMode("NONE");
    }
  );

  const displayPoints = useMemo(() => {
    return isDrawing && mousePosition
      ? [...activePoints, mousePosition]
      : activePoints;
  }, [activePoints, mousePosition, isDrawing]);

  // Vị trí nhãn diện tích tạm thời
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

  return (
    <>
      <HoverMarker position={mousePosition} />
      <Entity>
        <PolygonGraphics
          hierarchy={hierarchy}
          // GIẢI PHÁP: Bật perPositionHeight để Polygon lấy đúng độ cao Z của điểm pick được
          // Điều này ngăn nó chìm xuống dưới 3D Tiles hoặc Globe
          perPositionHeight={true}
          material={Cesium.Color.AQUA.withAlpha(0.3)}
          outline={true}
          outlineColor={Cesium.Color.AQUA}
          outlineWidth={2}
        />
      </Entity>

      {labelPos && (
        <Entity position={labelPos}>
          <LabelGraphics
            text={calculateTurfArea(displayPoints).toFixed(2) + " m²"}
            font="bold 12pt sans-serif"
            fillColor={Cesium.Color.WHITE}
            showBackground
            backgroundColor={Cesium.Color.BLUE.withAlpha(0.7)}
            horizontalOrigin={Cesium.HorizontalOrigin.CENTER}
            verticalOrigin={Cesium.VerticalOrigin.CENTER}
            disableDepthTestDistance={Number.POSITIVE_INFINITY}
          />
        </Entity>
      )}
      <MeasurementAnchors points={activePoints} />
    </>
  );
};
