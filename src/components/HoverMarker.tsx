// src/components/HoverMarker.tsx
import React from "react";
import { Entity, PointGraphics } from "resium";
import * as Cesium from "cesium";

interface PointEntityConfig {
  pixelSize: number;
  color: Cesium.Color;
  outlineWidth: number;
}
interface HoverMarkerProps {
  position: Cesium.Cartesian3 | undefined;
  pointConfig: PointEntityConfig;
}

export const HoverMarker: React.FC<HoverMarkerProps> = ({
  position,
  pointConfig,
}) => {
  if (!position) return null;

  return (
    <Entity position={position}>
      <PointGraphics
        pixelSize={pointConfig.pixelSize || 8}
        color={pointConfig.color}
        outlineWidth={pointConfig.outlineWidth}
        disableDepthTestDistance={Number.POSITIVE_INFINITY}
      />
    </Entity>
  );
};
