import React, { useMemo, useState } from "react";
import { Entity, PolygonGraphics, LabelGraphics } from "resium";
import * as Cesium from "cesium";
import { useMeasurement } from "../hooks/useMeasurement";
import { useMeasurementContext } from "./MeasurementContext";
import { calculateVolume } from "../utils/terrainUtils";
import { MeasurementAnchors } from "./MeasurementAnchors";

export const VolumeTool: React.FC<{ viewer: Cesium.Viewer }> = ({ viewer }) => {
  const { addHistory } = useMeasurementContext();
  const [isCalculating, setIsCalculating] = useState(false);

  const { activePoints, mousePosition, isDrawing } = useMeasurement(
    viewer,
    async () => {
      if (activePoints.length < 3) return;

      setIsCalculating(true);
      try {
        const result = await calculateVolume(viewer, activePoints, 10); // 10m grid
        addHistory({
          id: Date.now().toString(),
          type: "VOLUME",
          points: [...activePoints],
          result: `V: ${result.totalVolume.toFixed(2)} m³`,
        });
      } catch (e) {
        console.error(e);
      } finally {
        setIsCalculating(false);
      }
    }
  );

  const hierarchy = useMemo(() => {
    return new Cesium.CallbackProperty(() => {
      const pts =
        isDrawing && mousePosition
          ? [...activePoints, mousePosition]
          : activePoints;
      return pts.length >= 3 ? new Cesium.PolygonHierarchy(pts) : undefined;
    }, false);
  }, [activePoints, mousePosition, isDrawing]);

  return (
    <>
      <Entity>
        <PolygonGraphics
          hierarchy={hierarchy}
          material={Cesium.Color.GOLD.withAlpha(0.4)}
        />
      </Entity>
      <MeasurementAnchors points={activePoints} />
      {isCalculating && (
        <Entity position={activePoints[0]}>
          <LabelGraphics text="Calculating Volume..." showBackground />
        </Entity>
      )}
    </>
  );
};
