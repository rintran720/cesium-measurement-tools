import React, {
  createContext,
  useContext,
  useState,
  ReactNode,
  useCallback,
  useMemo,
} from "react";
import * as Cesium from "cesium";

// Define the types of measurements
export type MeasurementMode =
  | "NONE"
  | "DISTANCE"
  | "AREA"
  | "VOLUME"
  | "HEIGHT";

export type VolumeRenderMode = "mesh" | "pointcloud" | "extruded" | "tile";

export interface VolumeRenderConfig {
  zOffset: number;
  gridDensity: number;
  colorMode: "solid" | "height";
  /** Optional: GeoTIFF DSM/DTM URL for fast elevation sampling (bypasses Cesium terrain) */
  elevationRasterUrl?: string;
  /** Optional: 3D Tiles URL for VolumeTile mode - clones tiles within polygon using inverse clipping */
  tilesetUrl?: string;
  /** Which volume visualization was used (for history replay) */
  renderMode?: VolumeRenderMode;
}

/** Cached result of calculateHeightData - avoids recalc in MeasurementHistory */
export interface CachedHeightData {
  highPoint: Cesium.Cartesian3;
  floorPoint: Cesium.Cartesian3;
  projectedPoint: Cesium.Cartesian3;
  height: number;
  slopeDeg: number;
}

/** Cached segment mid-point + label for distance - avoids recalc in MeasurementHistory */
export interface CachedDistanceSegment {
  position: Cesium.Cartesian3;
  text: string;
}

// Structure of a finished measurement
export interface FinishedMeasurement {
  id: string;
  type: MeasurementMode;
  points: Cesium.Cartesian3[];
  result: string;
  renderConfig?: VolumeRenderConfig;
  /** Precomputed at add time so MeasurementHistory does not recalculate */
  cachedHeightData?: CachedHeightData;
  cachedDistanceSegments?: CachedDistanceSegment[];
  cachedAreaLabelPos?: Cesium.Cartesian3;
  cachedVolumeCenterPos?: Cesium.Cartesian3;
}

interface MeasurementContextType {
  mode: MeasurementMode;
  setMode: (mode: MeasurementMode) => void;
  viewer: Cesium.Viewer | undefined;
  setViewer: (viewer: Cesium.Viewer) => void;
  history: FinishedMeasurement[];
  addHistory: (item: FinishedMeasurement) => void;
  removeHistory: (id: string) => void;
  /** Update an existing measurement by id (e.g. volume renderConfig when re-saving from panel) */
  updateHistory: (
    id: string,
    updates: Partial<Omit<FinishedMeasurement, "id" | "type" | "points">>,
  ) => void;
  /** Revert history to the state at last Save (baseline). Does not clear saved baseline. */
  resetAll: () => void;
  /** Set baseline to given snapshot (call after successful Save with current history). Reset will revert to this. */
  setBaselineFromCurrent: (snapshot: FinishedMeasurement[]) => void;
  /** Load history from saved data (e.g. from localStorage or API). Also sets baseline to loaded data. */
  loadHistory: (loadedHistory: FinishedMeasurement[]) => void;
  /** Check if current history differs from baseline (has new items or removed items). */
  hasChanges: boolean;
  /** Id of the measurement currently selected (e.g. from MeasurementsList) */
  selectedMeasurementId: string | null;
  setSelectedMeasurementId: (id: string | null) => void;
  /** Id of the volume currently being previewed in the panel; MeasurementHistory hides only that item */
  previewingVolumeId: string | null;
  setPreviewingVolumeId: (id: string | null) => void;
}

const MeasurementContext = createContext<MeasurementContextType | undefined>(
  undefined,
);

export const MeasurementProvider: React.FC<{ children: ReactNode }> = ({
  children,
}) => {
  const [mode, setMode] = useState<MeasurementMode>("NONE");
  const [viewer, setViewer] = useState<Cesium.Viewer>();
  const [history, setHistory] = useState<FinishedMeasurement[]>([]);
  /** History at last Save; Reset reverts to this instead of clearing all. */
  const [baselineHistory, setBaselineHistory] = useState<FinishedMeasurement[]>([]);
  const [selectedMeasurementId, setSelectedMeasurementId] = useState<
    string | null
  >(null);
  const [previewingVolumeId, setPreviewingVolumeId] = useState<string | null>(
    null,
  );

  // Add a measurement result to the history. For VOLUME, keep panel open; others turn off the tool.
  const addHistory = useCallback((item: FinishedMeasurement) => {
    setHistory((prev) => [...prev, item]);
    if (item.type !== "VOLUME") {
      setMode("NONE");
    }
  }, []);

  // Delete a specific item
  const removeHistory = useCallback((id: string) => {
    setHistory((prev) => prev.filter((m) => m.id !== id));
    setSelectedMeasurementId((prev) => (prev === id ? null : prev));
  }, []);

  // Update an existing item (e.g. volume renderConfig)
  const updateHistory = useCallback(
    (
      id: string,
      updates: Partial<Omit<FinishedMeasurement, "id" | "type" | "points">>,
    ) => {
      setHistory((prev) =>
        prev.map((m) => (m.id === id ? { ...m, ...updates } : m)),
      );
    },
    [],
  );

  // Revert to baseline (state at last Save), not full clear
  const resetAll = useCallback(() => {
    setHistory([...baselineHistory]);
    setSelectedMeasurementId(null);
    setMode("NONE");
  }, [baselineHistory]);

  const setBaselineFromCurrent = useCallback((snapshot: FinishedMeasurement[]) => {
    setBaselineHistory([...snapshot]);
  }, []);

  // Load history from saved data (e.g. from localStorage or API). Also sets baseline.
  const loadHistory = useCallback((loadedHistory: FinishedMeasurement[]) => {
    setHistory([...loadedHistory]);
    setBaselineHistory([...loadedHistory]);
    setSelectedMeasurementId(null);
    setPreviewingVolumeId(null);
    setMode("NONE");
  }, []);

  // Check if history has changed compared to baseline (new items added or items removed)
  const hasChanges = useMemo(() => {
    if (history.length !== baselineHistory.length) return true;
    const baselineIds = new Set(baselineHistory.map((h) => h.id));
    const currentIds = new Set(history.map((h) => h.id));
    // Check if any IDs were added or removed
    if (baselineIds.size !== currentIds.size) return true;
    for (const id of currentIds) {
      if (!baselineIds.has(id)) return true;
    }
    return false;
  }, [history, baselineHistory]);

  return (
    <MeasurementContext.Provider
      value={{
        mode,
        setMode,
        viewer,
        setViewer,
        history,
        addHistory,
        removeHistory,
        updateHistory,
        resetAll,
        setBaselineFromCurrent,
        loadHistory,
        hasChanges,
        selectedMeasurementId,
        setSelectedMeasurementId,
        previewingVolumeId,
        setPreviewingVolumeId,
      }}
    >
      {children}
    </MeasurementContext.Provider>
  );
};

// eslint-disable-next-line react-refresh/only-export-components
export const useMeasurementContext = () => {
  const context = useContext(MeasurementContext);
  if (!context)
    throw new Error(
      "useMeasurementContext must be used within MeasurementProvider",
    );
  return context;
};
