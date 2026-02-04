import React from "react";
import { useMeasurementContext } from "./MeasurementContext";
import { DistanceTool } from "./DistanceTool";
import { AreaTool } from "./AreaTool";
import { VolumeTool } from "./VolumeTool";
import { MeasurementHistory } from "./MeasurementHistory";
import { HeightTool } from "./HeightTool";

/**
 * Manage the display of measurement tools and history
 */
export const MeasurementManager: React.FC = () => {
  const { mode, viewer } = useMeasurementContext();

  // If viewer is not initialized, don't render anything
  if (!viewer) return null;

  return (
    <>
      {/* 1. Always display the results of the measurements */}
      <MeasurementHistory />

      {/* 2. Display the corresponding tool when in measurement mode */}
      {mode === "DISTANCE" && <DistanceTool viewer={viewer} />}
      {mode === "AREA" && <AreaTool viewer={viewer} />}
      {mode === "VOLUME" && <VolumeTool viewer={viewer} />}
      {mode === "HEIGHT" && <HeightTool viewer={viewer} />}
    </>
  );
};
