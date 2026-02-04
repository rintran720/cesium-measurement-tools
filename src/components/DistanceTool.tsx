import React, { useMemo } from "react";
import { Entity, PolylineGraphics, LabelGraphics } from "resium";
import * as Cesium from "cesium";
import { useMeasurement } from "../hooks/useMeasurement";
import { useMeasurementContext } from "./MeasurementContext";
import { MeasurementAnchors } from "./MeasurementAnchors";
import { HoverMarker } from "./HoverMarker";
import { calculateTurfDistance } from "../utils/measureMath";

export const DistanceTool: React.FC<{ viewer?: Cesium.Viewer }> = ({
  viewer,
}) => {
  const { addHistory, setMode } = useMeasurementContext();

  const { activePoints, mousePosition, isDrawing } = useMeasurement(
    viewer,
    (finalPoints) => {
      if (finalPoints.length < 2) {
        setMode("NONE");
        return;
      }

      // Tính tổng khoảng cách bằng Turf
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

  const polylinePositions = useMemo(() => {
    return new Cesium.CallbackProperty(() => displayPoints, false);
  }, [displayPoints]);

  // Tính nhãn cho từng đoạn nhỏ
  const segments = useMemo(() => {
    const results = [];
    for (let i = 0; i < displayPoints.length - 1; i++) {
      const p1 = displayPoints[i];
      const p2 = displayPoints[i + 1];
      const dist = Cesium.Cartesian3.distance(p1, p2); // Đoạn ngắn dùng Cartesian3 là đủ
      const mid = Cesium.Cartesian3.lerp(p1, p2, 0.5, new Cesium.Cartesian3());
      results.push({
        pos: mid,
        txt:
          dist > 1000
            ? `${(dist / 1000).toFixed(2)} km`
            : `${dist.toFixed(2)} m`,
      });
    }
    return results;
  }, [displayPoints]);

  return (
    <>
      <HoverMarker position={mousePosition} />
      <Entity>
        <PolylineGraphics
          positions={polylinePositions}
          width={4}
          material={Cesium.Color.CHARTREUSE}
          depthFailMaterial={
            new Cesium.PolylineDashMaterialProperty({
              color: Cesium.Color.CHARTREUSE.withAlpha(0.5),
              dashLength: 16,
            })
          }
        />
      </Entity>
      {segments.map((s, i) => (
        <Entity key={i} position={s.pos}>
          <LabelGraphics
            text={s.txt}
            font="12px sans-serif"
            showBackground
            horizontalOrigin={Cesium.HorizontalOrigin.CENTER}
            verticalOrigin={Cesium.VerticalOrigin.CENTER}
            disableDepthTestDistance={Number.POSITIVE_INFINITY}
          />
        </Entity>
      ))}
      <MeasurementAnchors points={activePoints} />
    </>
  );
};
