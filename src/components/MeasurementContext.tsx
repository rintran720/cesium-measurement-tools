import React, {
  createContext,
  useContext,
  useState,
  ReactNode,
  useCallback,
} from "react";
import * as Cesium from "cesium";

// Define the types of measurements
export type MeasurementMode =
  | "NONE"
  | "DISTANCE"
  | "AREA"
  | "VOLUME"
  | "HEIGHT";

// Structure of a finished measurement
export interface FinishedMeasurement {
  id: string;
  type: MeasurementMode;
  points: Cesium.Cartesian3[];
  result: string;
}

interface MeasurementContextType {
  mode: MeasurementMode;
  setMode: (mode: MeasurementMode) => void;
  viewer: Cesium.Viewer | undefined;
  setViewer: (viewer: Cesium.Viewer) => void;
  history: FinishedMeasurement[];
  addHistory: (item: FinishedMeasurement) => void;
  removeHistory: (id: string) => void;
  resetAll: () => void;
}

const MeasurementContext = createContext<MeasurementContextType | undefined>(
  undefined
);

export const MeasurementProvider: React.FC<{ children: ReactNode }> = ({
  children,
}) => {
  const [mode, setMode] = useState<MeasurementMode>("NONE");
  const [viewer, setViewer] = useState<Cesium.Viewer>();
  const [history, setHistory] = useState<FinishedMeasurement[]>([]);

  // Add a measurement result to the history and turn off the drawing mode
  const addHistory = useCallback((item: FinishedMeasurement) => {
    setHistory((prev) => [...prev, item]);
    setMode("NONE"); // Turn off the tool immediately after completion
  }, []);

  // Delete a specific item
  const removeHistory = useCallback((id: string) => {
    setHistory((prev) => prev.filter((m) => m.id !== id));
  }, []);

  // Delete everything
  const resetAll = useCallback(() => {
    setHistory([]);
    setMode("NONE");
  }, []);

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
        resetAll,
      }}
    >
      {children}
    </MeasurementContext.Provider>
  );
};

export const useMeasurementContext = () => {
  const context = useContext(MeasurementContext);
  if (!context)
    throw new Error(
      "useMeasurementContext must be used within MeasurementProvider"
    );
  return context;
};
