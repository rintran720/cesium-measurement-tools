import React, {
  createContext,
  useContext,
  useState,
  ReactNode,
  useCallback,
} from "react";
import * as Cesium from "cesium";

// Định nghĩa các loại phép đo
export type MeasurementMode = "NONE" | "DISTANCE" | "AREA" | "VOLUME";

// Cấu trúc một phép đo đã hoàn thành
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

  // Thêm một kết quả đo vào lịch sử và tắt chế độ vẽ
  const addHistory = useCallback((item: FinishedMeasurement) => {
    setHistory((prev) => [...prev, item]);
    setMode("NONE"); // Tắt tool ngay sau khi hoàn thành
  }, []);

  // Xóa một mục cụ thể
  const removeHistory = useCallback((id: string) => {
    setHistory((prev) => prev.filter((m) => m.id !== id));
  }, []);

  // Xóa sạch toàn bộ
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
