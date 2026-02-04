// src/components/HoverMarker.tsx
import React from "react";
import { Entity, PointGraphics } from "resium";
import * as Cesium from "cesium";
import type { MeasurementMode } from "./MeasurementContext";
import { MEASUREMENT_CONFIG } from "../common/constants/measure";

interface HoverMarkerProps {
  position: Cesium.Cartesian3 | undefined;
  type: MeasurementMode;
}

export const HoverMarker: React.FC<HoverMarkerProps> = ({ position, type }) => {
  if (!position) return null;

  const config = MEASUREMENT_CONFIG[type as keyof typeof MEASUREMENT_CONFIG];

  return (
    <Entity position={position}>
      <PointGraphics
        pixelSize={config.pointSize || 8}
        color={config.color}
        outlineWidth={config.pointOutlineWidth}
        disableDepthTestDistance={Number.POSITIVE_INFINITY}
      />
    </Entity>
  );
};
