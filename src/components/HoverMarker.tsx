// src/components/HoverMarker.tsx
import React from "react";
import { Entity, PointGraphics } from "resium";
import * as Cesium from "cesium";

interface HoverMarkerProps {
  position: Cesium.Cartesian3 | undefined;
}

export const HoverMarker: React.FC<HoverMarkerProps> = ({ position }) => {
  if (!position) return null;

  return (
    <Entity position={position}>
      <PointGraphics
        pixelSize={10}
        color={Cesium.Color.YELLOW}
        outlineColor={Cesium.Color.BLACK}
        outlineWidth={2}
        // Ensure marker always stays on top, not hidden by terrain
        disableDepthTestDistance={Number.POSITIVE_INFINITY}
      />
    </Entity>
  );
};
