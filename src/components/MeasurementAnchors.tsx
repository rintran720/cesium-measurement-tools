// src/components/MeasurementAnchors.tsx
import React from "react";
import { Entity, PointGraphics } from "resium";
import * as Cesium from "cesium";

interface Props {
  points: Cesium.Cartesian3[];
}

export const MeasurementAnchors: React.FC<Props> = ({ points }) => {
  return (
    <>
      {points.map((p, index) => (
        <Entity
          key={index}
          position={p}
          // The ID is crucial for the pick() function to identify which point is being dragged
          id={{ name: "anchor", index: index }}
        >
          <PointGraphics
            pixelSize={12}
            color={Cesium.Color.WHITE}
            outlineColor={Cesium.Color.BLUE}
            outlineWidth={2}
            disableDepthTestDistance={Number.POSITIVE_INFINITY} // Always stay on top
          />
        </Entity>
      ))}
    </>
  );
};
