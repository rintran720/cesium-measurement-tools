import React from "react";
import { useMeasurementContext } from "./MeasurementContext";
import type { VolumeRenderConfig } from "./MeasurementContext";
import { DistanceTool } from "./DistanceTool";
import { AreaTool } from "./AreaTool";
import { VolumeTool } from "./VolumeTool";
import { MeasurementHistory } from "./MeasurementHistory";
import { HeightTool } from "./HeightTool";
import { VolumeVisualizePanel } from "./VolumeVisualizePanel";

/**
 * Manage the display of measurement tools and history
 */
export const MeasurementManager: React.FC = () => {
  const {
    mode,
    viewer,
    history,
    selectedMeasurementId,
    setSelectedMeasurementId,
    setPreviewingVolumeId,
    updateHistory,
  } = useMeasurementContext();

  const selectedMeasurement =
    selectedMeasurementId != null
      ? history.find((m) => m.id === selectedMeasurementId)
      : null;
  const showVolumePanelFromList =
    selectedMeasurement?.type === "VOLUME" &&
    viewer &&
    selectedMeasurement.points.length >= 3;

  const handleCloseVolumePanelFromList = () => {
    setSelectedMeasurementId(null);
    setPreviewingVolumeId(null);
  };

  const handleVolumePanelFromListComplete = (
    volume: number,
    config: VolumeRenderConfig,
  ) => {
    if (!selectedMeasurementId) return;
    updateHistory(selectedMeasurementId, {
      result: `${volume.toFixed(2)} m³`,
      renderConfig: config,
    });
  };

  // If viewer is not initialized, don't render anything
  if (!viewer) return null;

  return (
    <>
      {/* 1. Always display the results of the measurements */}
      <MeasurementHistory viewer={viewer} />

      {/* 2. Display the corresponding tool when in measurement mode */}
      {mode === "DISTANCE" && <DistanceTool viewer={viewer} />}
      {mode === "AREA" && <AreaTool viewer={viewer} />}
      {mode === "VOLUME" && <VolumeTool viewer={viewer} />}
      {mode === "HEIGHT" && <HeightTool viewer={viewer} />}

      {/* 3. When a volume is selected from MeasurementsList, show panel on the right (same position as VolumeTool panel) */}
      {showVolumePanelFromList && selectedMeasurement && (
        <VolumeVisualizePanel
          viewer={viewer}
          points={selectedMeasurement.points}
          volumeId={selectedMeasurement.id}
          onClose={handleCloseVolumePanelFromList}
          onRenderComplete={handleVolumePanelFromListComplete}
          skipAutoSave
          initialConfig={selectedMeasurement.renderConfig}
          onPreviewConfig={(config) =>
            selectedMeasurementId &&
            updateHistory(selectedMeasurementId, { renderConfig: config })
          }
        />
      )}
    </>
  );
};
